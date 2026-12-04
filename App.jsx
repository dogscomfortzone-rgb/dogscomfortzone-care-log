import React, { useState, useEffect, useMemo } from 'react';
import { supabase, isSupabaseConfigured } from './supabaseClient';
import {
  Camera, Video, Plus, Trash2, Edit3, Check, X, Lock,
  Archive, Download, LogOut, Clock, Utensils, Droplets,
  ChevronLeft, ChevronRight, AlertCircle, CheckCircle2, Copy, Calendar, RotateCcw
} from 'lucide-react';

const MAX_VIDEO_SIZE_MB = 25;
const MAX_VIDEO_SIZE_BYTES = MAX_VIDEO_SIZE_MB * 1024 * 1024;

// 瀏覽器端照片自動壓縮（最長邊 1600px、JPEG 品質 0.82）
function compressImageFile(file, maxDimension = 1600, quality = 0.82) {
  return new Promise((resolve) => {
    if (!file || !file.type.startsWith('image/')) {
      return resolve(file);
    }
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        if (width > height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) return resolve(file);
          const baseName = file.name.replace(/\.[^/.]+$/, '');
          const compressed = new File([blob], `${baseName}.jpg`, {
            type: 'image/jpeg',
            lastModified: Date.now(),
          });
          resolve(compressed.size < file.size ? compressed : file);
        },
        'image/jpeg',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

// 狗宿喜正式品牌 Logo（圖片版，自動融合白底）
const BrandLogo = () => (
  <div className="flex items-center select-none">
    <img
      src="/logo.jpg"
      alt="狗宿喜 DOGS COMFORT ZONE"
      className="h-11 w-auto object-contain mix-blend-multiply"
    />
  </div>
);

const DEFAULT_PERIODS = [
  { id: 'p1', label: '早上吃飯', time: '08:00 - 09:00', isMeal: true },
  { id: 'p2', label: '早上散步', time: '09:30 - 10:30', isMeal: false },
  { id: 'p3', label: '中午互動', time: '12:30 - 13:30', isMeal: false },
  { id: 'p4', label: '下午散步', time: '16:00 - 17:00', isMeal: false },
  { id: 'p5', label: '晚餐吃飯', time: '18:00 - 19:00', isMeal: true },
  { id: 'p6', label: '睡前散步', time: '21:00 - 21:40', isMeal: false },
];

const DEFAULT_ACTIVITY_TAGS = ['精神超好', '開心搖尾巴', '安穩休息睡覺', '主動找人撒嬌', '跟夥伴玩得很開心', '稍微有點想家', '低壓適應良好'];
const DEFAULT_EAT_STATUSES = ['全吃光', '剩一點點', '吃一半', '沒吃', '餵藥完成'];
const DEFAULT_DRINK_STATUSES = ['正常喝水', '喝很多', '喝很少', '未喝水'];
const DEFAULT_SPECIAL_CARES = ['擦藥', '點眼藥', '餵保健品', '清耳朵', '擦腳腳梳毛', '環境減壓安撫'];

const PEE_TYPES = ['正常淡黃', '顏色偏深', '少量多次', '標記做記號'];
const POOP_TYPES = ['正常成型', '偏軟便', '拉肚子/水便', '偏硬顆粒', '帶點黏液'];

const SAMPLE_DOGS = [
  {
    id: 'demo-dog-1',
    name: '豆豆',
    breed: '柴犬',
    room: '陽光 VIP 01',
    owner_name: '陳小姐',
    owner_phone_last4: '8821',
    care_notes: '散步看到大狗會比較緊張，建議低壓慢走；早餐需拌入益生菌。',
    avatar_url: '',
    status: 'active',
    check_in_date: new Date().toISOString().split('T')[0],
  },
];

function getLocalTodayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parsePeriodStartMinutes(periodTime = '') {
  const match = String(periodTime).match(/(\d{1,2}):(\d{2})/);
  if (!match) return 9999;
  return Number(match[1]) * 60 + Number(match[2]);
}

function EditableOptionManager({
  title,
  options,
  selected,
  onToggle,
  onUpdateOptions,
  accentClass = 'bg-[#7C5E44] text-white',
  allowDeselectSingle = false,
}) {
  const [managing, setManaging] = useState(false);
  const [newItem, setNewItem] = useState('');
  const [editingIdx, setEditingIdx] = useState(null);
  const [editingText, setEditingText] = useState('');

  const handleAdd = () => {
    const trimmed = newItem.trim();
    if (!trimmed || options.includes(trimmed)) return;
    const updated = [...options, trimmed];
    onUpdateOptions(updated);
    onToggle(trimmed);
    setNewItem('');
  };

  const handleSaveEdit = (idx) => {
    const trimmed = editingText.trim();
    if (!trimmed) return;
    const oldVal = options[idx];
    const updated = options.map((item, i) => (i === idx ? trimmed : item));
    onUpdateOptions(updated);
    if (Array.isArray(selected) && selected.includes(oldVal)) {
      onToggle(oldVal, trimmed);
    } else if (selected === oldVal) {
      onToggle(trimmed);
    }
    setEditingIdx(null);
  };

  const handleDelete = (idx) => {
    const target = options[idx];
    const updated = options.filter((_, i) => i !== idx);
    onUpdateOptions(updated);
    if (Array.isArray(selected) && selected.includes(target)) {
      onToggle(target);
    } else if (selected === target) {
      onToggle('');
    }
  };

  const handleOptionClick = (opt) => {
    if (!Array.isArray(selected) && allowDeselectSingle && selected === opt) {
      onToggle('');
    } else {
      onToggle(opt);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-bold text-[#4A3828]">{title}</span>
          {!Array.isArray(selected) && allowDeselectSingle && (
            <button
              type="button"
              onClick={() => onToggle('')}
              className={`text-[11px] px-2.5 py-0.5 rounded-full border transition ${
                !selected
                  ? 'bg-[#8C6D53] text-white border-transparent font-bold'
                  : 'bg-[#FAF7F2] text-[#8C6D53] border-[#E3D7C6] hover:bg-[#F2ECE1]'
              }`}
            >
              都不選
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setManaging(!managing)}
          className="text-xs px-2.5 py-1 rounded-full bg-[#EFE7DC] text-[#7C5E44] font-medium hover:bg-[#E5D9C8] transition shrink-0"
        >
          {managing ? '完成管理' : '管理/新增'}
        </button>
      </div>

      {!managing ? (
        <div className="flex flex-wrap gap-2">
          {options.map((opt) => {
            const isSelected = Array.isArray(selected) ? selected.includes(opt) : selected === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => handleOptionClick(opt)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                  isSelected
                    ? `${accentClass} border-transparent shadow-sm`
                    : 'bg-white text-[#5C4938] border-[#E3D7C6] hover:bg-[#F7F1E8]'
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="p-3 rounded-xl bg-[#F9F5EE] border border-[#E3D7C6] space-y-2.5">
          <div className="flex gap-2">
            <input
              type="text"
              value={newItem}
              onChange={(e) => setNewItem(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAdd())}
              placeholder="輸入新項目名稱..."
              className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-[#D8C8B4] bg-white focus:outline-none focus:border-[#7C5E44]"
            />
            <button
              type="button"
              onClick={handleAdd}
              className="px-3 py-1.5 rounded-lg bg-[#7C5E44] text-white text-xs font-bold hover:bg-[#654B35]"
            >
              + 新增
            </button>
          </div>
          <div className="space-y-1.5 max-h-44 overflow-y-auto">
            {options.map((opt, idx) => (
              <div key={idx} className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-[#EAE0D2]">
                {editingIdx === idx ? (
                  <>
                    <input
                      type="text"
                      value={editingText}
                      onChange={(e) => setEditingText(e.target.value)}
                      className="flex-1 text-xs px-2 py-1 border border-[#7C5E44] rounded"
                    />
                    <button type="button" onClick={() => handleSaveEdit(idx)} className="text-emerald-700 p-1">
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => setEditingIdx(null)} className="text-gray-400 p-1">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : (
                  <>
                    <span className="text-xs text-[#4A3828] font-medium">{opt}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingIdx(idx);
                          setEditingText(opt);
                        }}
                        className="text-[#8C6D53] hover:text-[#4A3828] p-1"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(idx)}
                        className="text-rose-500 hover:text-rose-700 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [viewMode, setViewMode] = useState('staff');
  const [staffUser, setStaffUser] = useState(null);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginStaffName, setLoginStaffName] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [publicDogId, setPublicDogId] = useState(null);
  const [ownerUnlocked, setOwnerUnlocked] = useState(false);
  const [phoneInput, setPhoneInput] = useState('');
  const [phoneError, setPhoneError] = useState('');

  const [dogs, setDogs] = useState([]);
  const [selectedDogId, setSelectedDogId] = useState('');
  const [logs, setLogs] = useState([]);
  const [loadingData, setLoadingData] = useState(true);

  const [periods, setPeriods] = useState(DEFAULT_PERIODS);
  const [activityTags, setActivityTags] = useState(DEFAULT_ACTIVITY_TAGS);
  const [eatStatuses, setEatStatuses] = useState(DEFAULT_EAT_STATUSES);
  const [drinkStatuses, setDrinkStatuses] = useState(DEFAULT_DRINK_STATUSES);
  const [specialCares, setSpecialCares] = useState(DEFAULT_SPECIAL_CARES);

  const [selectedPeriodId, setSelectedPeriodId] = useState('p1');
  const [showCustomPeriodForm, setShowCustomPeriodForm] = useState(false);
  const [customPeriodName, setCustomPeriodName] = useState('');
  const [customPeriodTime, setCustomPeriodTime] = useState('');
  const [saveCustomPeriod, setSaveCustomPeriod] = useState(true);

  const [managingPeriods, setManagingPeriods] = useState(false);
  const [editingPeriodId, setEditingPeriodId] = useState(null);
  const [editingPeriodLabel, setEditingPeriodLabel] = useState('');
  const [editingPeriodTime, setEditingPeriodTime] = useState('');

  const [selectedActivities, setSelectedActivities] = useState(['精神超好']);
  const [eatStatus, setEatStatus] = useState('');
  const [eatGrams, setEatGrams] = useState('');
  const [drinkStatus, setDrinkStatus] = useState('');
  const [drinkMl, setDrinkMl] = useState('');
  const [peeRecords, setPeeRecords] = useState([]);
  const [poopRecords, setPoopRecords] = useState([]);
  const [selectedSpecials, setSelectedSpecials] = useState([]);
  const [note, setNote] = useState('');
  const [pendingFiles, setPendingFiles] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  const [editingLog, setEditingLog] = useState(null);
  const [editForm, setEditForm] = useState(null);
  const [editPendingFiles, setEditPendingFiles] = useState([]);
  const [savingEdit, setSavingEdit] = useState(false);

  const [dogModalOpen, setDogModalOpen] = useState(false);
  const [editingDog, setEditingDog] = useState(null);
  const [dogForm, setDogForm] = useState({
    name: '', breed: '', room: '', owner_name: '', owner_phone_last4: '', care_notes: ''
  });

  const [lightbox, setLightbox] = useState({ open: false, items: [], index: 0 });
  const [archiveDetailDog, setArchiveDetailDog] = useState(null);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3800);
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ownerParam = params.get('owner');
    if (ownerParam) {
      setPublicDogId(ownerParam);
      setViewMode('owner_public');
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setStaffUser({ email: 'demo@dogscomfort.tw', name: '値班照護員（展示模式）' });
      return;
    }
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        const displayName = session.user.user_metadata?.staff_name || session.user.email.split('@')[0];
        setStaffUser({ email: session.user.email, name: displayName });
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        const displayName = session.user.user_metadata?.staff_name || session.user.email.split('@')[0];
        setStaffUser({ email: session.user.email, name: displayName });
      } else {
        setStaffUser(null);
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  const fetchAllData = async () => {
    setLoadingData(true);
    if (!isSupabaseConfigured) {
      setDogs(SAMPLE_DOGS);
      setSelectedDogId(SAMPLE_DOGS[0].id);
      setLoadingData(false);
      return;
    }

    try {
      const { data: dogsData, error: dogsErr } = await supabase
        .from('dogs')
        .select('*')
        .order('created_at', { ascending: true });
      if (dogsErr) throw dogsErr;

      const list = dogsData || [];
      setDogs(list);

      if (publicDogId) {
        setSelectedDogId(publicDogId);
      } else {
        const firstActive = list.find((d) => d.status === 'active') || list[0];
        if (firstActive && !selectedDogId) setSelectedDogId(firstActive.id);
      }

      const { data: logsData, error: logsErr } = await supabase
        .from('care_logs')
        .select('*')
        .order('created_at', { ascending: false });
      if (!logsErr && logsData) setLogs(logsData);

      const { data: optsData } = await supabase.from('custom_options').select('*');
      if (optsData) {
        optsData.forEach((row) => {
          if (
            row.id === 'periods' &&
            Array.isArray(row.option_value) &&
            row.option_value.length > 0 &&
            row.option_value[0]?.label
          ) {
            setPeriods(row.option_value);
            setSelectedPeriodId(row.option_value[0].id);
          }
          if (row.id === 'activity_tags' && Array.isArray(row.option_value) && row.option_value.length > 0) {
            setActivityTags(row.option_value);
          }
          if (row.id === 'eat_statuses' && Array.isArray(row.option_value) && row.option_value.length > 0) {
            setEatStatuses(row.option_value);
          }
          if (row.id === 'drink_statuses' && Array.isArray(row.option_value) && row.option_value.length > 0) {
            setDrinkStatuses(row.option_value);
          }
          if (row.id === 'special_cares' && Array.isArray(row.option_value) && row.option_value.length > 0) {
            setSpecialCares(row.option_value);
          }
        });
      }
    } catch (err) {
      console.error('載入資料失敗:', err);
      showToast('讀取雲端資料時發生錯誤，請檢查連線設定');
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    fetchAllData();
  }, [publicDogId]);

  const syncCustomOption = async (id, value) => {
    if (!isSupabaseConfigured) return;
    await supabase.from('custom_options').upsert({ id, option_value: value, updated_at: new Date().toISOString() });
  };

  const handleSavePeriodEdit = (id) => {
    if (!editingPeriodLabel.trim()) return;
    const updated = periods.map((p) =>
      p.id === id
        ? { ...p, label: editingPeriodLabel.trim(), time: editingPeriodTime.trim() || p.time }
        : p
    );
    setPeriods(updated);
    syncCustomOption('periods', updated);
    setEditingPeriodId(null);
    showToast('照護時段時間已更新並同步');
  };

  const handleDeletePeriod = (id) => {
    if (periods.length <= 1) return showToast('至少需保留一個照護時段');
    const updated = periods.filter((p) => p.id !== id);
    setPeriods(updated);
    syncCustomOption('periods', updated);
    if (selectedPeriodId === id && updated[0]) {
      setSelectedPeriodId(updated[0].id);
    }
    showToast('已移除該時段按鈕');
  };

  const handleResetDefaultPeriods = () => {
    setPeriods(DEFAULT_PERIODS);
    setSelectedPeriodId(DEFAULT_PERIODS[0].id);
    syncCustomOption('periods', DEFAULT_PERIODS);
    showToast('已還原預設 6 個照護時段！');
  };

  const handleStaffLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: loginEmail.trim(),
        password: loginPassword,
      });
      if (error) throw error;
      if (loginStaffName.trim()) {
        await supabase.auth.updateUser({ data: { staff_name: loginStaffName.trim() } });
        setStaffUser({ email: data.user.email, name: loginStaffName.trim() });
      }
      showToast('登入成功！系統已自動綁定您的照護員姓名');
    } catch (err) {
      setAuthError(err.message || '帳號或密碼錯誤，請確認 Supabase Authentication 設定');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleStaffLogout = async () => {
    if (isSupabaseConfigured) await supabase.auth.signOut();
    setStaffUser(null);
  };

  const activeDogs = useMemo(() => dogs.filter((d) => d.status === 'active'), [dogs]);
  const archivedDogs = useMemo(() => dogs.filter((d) => d.status === 'archived'), [dogs]);
  const currentDog = useMemo(
    () => dogs.find((d) => d.id === (publicDogId || selectedDogId)) || activeDogs[0] || dogs[0],
    [dogs, selectedDogId, publicDogId, activeDogs]
  );

  const currentDogLogs = useMemo(
    () => (currentDog ? logs.filter((l) => l.dog_id === currentDog.id) : []),
    [logs, currentDog]
  );

  const todayStats = useMemo(() => {
    const todayStr = getLocalTodayStr();
    const todayLogs = currentDogLogs.filter((l) => (l.log_date || l.created_at?.slice(0, 10)) === todayStr);
    const totalGrams = todayLogs.reduce((acc, l) => acc + (Number(l.eat_grams) || 0), 0);
    const totalMl = todayLogs.reduce((acc, l) => acc + (Number(l.drink_ml) || 0), 0);
    const totalPee = todayLogs.reduce((acc, l) => acc + (Array.isArray(l.pee_records) ? l.pee_records.length : 0), 0);
    const totalPoop = todayLogs.reduce((acc, l) => acc + (Array.isArray(l.poop_records) ? l.poop_records.length : 0), 0);
    return { totalGrams, totalMl, totalPee, totalPoop, count: todayLogs.length };
  }, [currentDogLogs]);

  const prepareSelectedFiles = (rawFiles) => {
    const accepted = [];
    const oversizedVideos = [];

    rawFiles.forEach((file) => {
      const isVideo = file.type.startsWith('video');
      if (isVideo && file.size > MAX_VIDEO_SIZE_BYTES) {
        const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
        oversizedVideos.push(`${file.name}（${sizeMb} MB）`);
        return;
      }
      accepted.push({
        file,
        previewUrl: URL.createObjectURL(file),
        type: isVideo ? 'video' : 'image',
      });
    });

    if (oversizedVideos.length > 0) {
      window.alert(
        `以下影片超過 ${MAX_VIDEO_SIZE_MB}MB 上限，無法上傳：\n${oversizedVideos.join('\n')}\n\n💡 建議做法：\n1. 改錄 5～10 秒以內的短片\n2. 在 iPhone「檔案 / 捷徑」中選擇「編碼媒體」轉成 1080p 或 720p 後再上傳`
      );
    }
    return accepted;
  };

  const handleFileSelect = (e) => {
    const files = Array.from(e.target.files || []);
    const accepted = prepareSelectedFiles(files);
    if (accepted.length > 0) {
      setPendingFiles((prev) => [...prev, ...accepted]);
    }
    e.target.value = '';
  };

  const removePendingFile = (idx) => {
    setPendingFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const uploadMediaItems = async (dogId, items) => {
    const uploaded = [];
    for (const item of items) {
      let fileToUpload = item.file;
      if (fileToUpload && item.type === 'image') {
        fileToUpload = await compressImageFile(fileToUpload);
      }

      if (isSupabaseConfigured && fileToUpload) {
        const ext = fileToUpload.name.split('.').pop() || (item.type === 'image' ? 'jpg' : 'mp4');
        const filePath = `${dogId}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
        const { error: upErr } = await supabase.storage.from('pet-media').upload(filePath, fileToUpload);
        if (upErr) throw upErr;
        const { data: pubUrl } = supabase.storage.from('pet-media').getPublicUrl(filePath);
        uploaded.push({ url: pubUrl.publicUrl, type: item.type });
      } else {
        uploaded.push({ url: item.previewUrl, type: item.type });
      }
    }
    return uploaded;
  };

  const handleSubmitLog = async (e) => {
    e.preventDefault();
    if (!currentDog) return showToast('請先新增或選擇一隻住宿毛孩');
    setSubmitting(true);

    try {
      let periodLabel = '';
      let periodTime = '';
      if (showCustomPeriodForm) {
        if (!customPeriodName.trim()) {
          setSubmitting(false);
          return showToast('請輸入自訂時段名稱');
        }
        periodLabel = customPeriodName.trim();
        periodTime = customPeriodTime.trim() || new Date().toTimeString().slice(0, 5);
        if (saveCustomPeriod) {
          const newP = { id: `p-${Date.now()}`, label: periodLabel, time: periodTime, isMeal: true };
          const updatedPeriods = [...periods, newP];
          setPeriods(updatedPeriods);
          syncCustomOption('periods', updatedPeriods);
          setSelectedPeriodId(newP.id);
        }
      } else {
        const pObj = periods.find((p) => p.id === selectedPeriodId) || periods[0] || DEFAULT_PERIODS[0];
        periodLabel = pObj.label;
        periodTime = pObj.time;
      }

      const uploadedMedia = await uploadMediaItems(currentDog.id, pendingFiles);

      const newRecord = {
        dog_id: currentDog.id,
        period_label: periodLabel,
        period_time: periodTime,
        log_date: getLocalTodayStr(),
        staff_name: staffUser?.name || '值班照護員',
        activity_tags: selectedActivities,
        eat_status: eatStatus,
        eat_grams: Number(eatGrams) || 0,
        drink_status: drinkStatus,
        drink_ml: Number(drinkMl) || 0,
        pee_records: peeRecords,
        poop_records: poopRecords,
        special_care: selectedSpecials,
        note: note.trim(),
        media_files: uploadedMedia,
      };

      if (isSupabaseConfigured) {
        const { data, error } = await supabase.from('care_logs').insert(newRecord).select().single();
        if (error) throw error;
        setLogs((prev) => [data, ...prev]);
      } else {
        setLogs((prev) => [{ ...newRecord, id: `log-${Date.now()}`, created_at: new Date().toISOString() }, ...prev]);
      }

      setEatStatus('');
      setEatGrams('');
      setDrinkStatus('');
      setDrinkMl('');
      setPeeRecords([]);
      setPoopRecords([]);
      setSelectedSpecials([]);
      setNote('');
      setPendingFiles([]);
      setShowCustomPeriodForm(false);
      setCustomPeriodName('');
      setCustomPeriodTime('');
      showToast(`已成功送出「${currentDog.name}」的照護紀錄！`);
    } catch (err) {
      console.error(err);
      const msg = err.message || '';
      if (msg.includes('maximum allowed size')) {
        showToast(`送出失敗：檔案超過雲端 ${MAX_VIDEO_SIZE_MB}MB 上限，請縮短影片後重試`);
      } else {
        showToast('送出失敗：' + (msg || '請確認儲存桶權限'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const openEditLogModal = (log) => {
    setEditingLog(log);
    setEditPendingFiles([]);
    setEditForm({
      log_date: log.log_date || getLocalTodayStr(),
      period_label: log.period_label || '',
      period_time: log.period_time || '',
      activity_tags: Array.isArray(log.activity_tags) ? [...log.activity_tags] : [],
      eat_status: log.eat_status || '',
      eat_grams: log.eat_grams ? String(log.eat_grams) : '',
      drink_status: log.drink_status || '',
      drink_ml: log.drink_ml ? String(log.drink_ml) : '',
      pee_records: Array.isArray(log.pee_records) ? [...log.pee_records] : [],
      poop_records: Array.isArray(log.poop_records) ? [...log.poop_records] : [],
      special_care: Array.isArray(log.special_care) ? [...log.special_care] : [],
      note: log.note || '',
      media_files: Array.isArray(log.media_files) ? [...log.media_files] : [],
    });
  };

  const handleEditFileSelect = (e) => {
    const files = Array.from(e.target.files || []);
    const accepted = prepareSelectedFiles(files);
    if (accepted.length > 0) {
      setEditPendingFiles((prev) => [...prev, ...accepted]);
    }
    e.target.value = '';
  };

  const removeExistingEditMedia = (idx) => {
    setEditForm((prev) => ({
      ...prev,
      media_files: prev.media_files.filter((_, i) => i !== idx),
    }));
  };

  const removeNewEditMedia = (idx) => {
    setEditPendingFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveEditLog = async (e) => {
    e.preventDefault();
    if (!editingLog || !editForm) return;
    setSavingEdit(true);

    try {
      const newlyUploaded = await uploadMediaItems(editingLog.dog_id, editPendingFiles);
      const mergedMedia = [...(editForm.media_files || []), ...newlyUploaded];

      const updatedFields = {
        log_date: editForm.log_date || editingLog.log_date,
        period_label: editForm.period_label.trim() || editingLog.period_label,
        period_time: editForm.period_time.trim() || editingLog.period_time,
        activity_tags: editForm.activity_tags,
        eat_status: editForm.eat_status,
        eat_grams: Number(editForm.eat_grams) || 0,
        drink_status: editForm.drink_status,
        drink_ml: Number(editForm.drink_ml) || 0,
        pee_records: editForm.pee_records,
        poop_records: editForm.poop_records,
        special_care: editForm.special_care,
        note: editForm.note.trim(),
        media_files: mergedMedia,
      };

      if (isSupabaseConfigured) {
        const { data, error } = await supabase
          .from('care_logs')
          .update(updatedFields)
          .eq('id', editingLog.id)
          .select()
          .single();
        if (error) throw error;
        setLogs((prev) => prev.map((l) => (l.id === editingLog.id ? data : l)));
      } else {
        setLogs((prev) => prev.map((l) => (l.id === editingLog.id ? { ...l, ...updatedFields } : l)));
      }
      setEditingLog(null);
      setEditForm(null);
      setEditPendingFiles([]);
      showToast('照護紀錄與照片已更新！');
    } catch (err) {
      const msg = err.message || '';
      if (msg.includes('maximum allowed size')) {
        showToast(`修改失敗：檔案超過雲端 ${MAX_VIDEO_SIZE_MB}MB 上限，請縮短影片後重試`);
      } else {
        showToast('修改失敗：' + (msg || '請稍後再試'));
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteLog = async (log) => {
    if (!window.confirm(`確定要刪除「${log.period_label}」這筆照護紀錄嗎？`)) return;
    try {
      if (isSupabaseConfigured) {
        const { error } = await supabase.from('care_logs').delete().eq('id', log.id);
        if (error) throw error;
      }
      setLogs((prev) => prev.filter((l) => l.id !== log.id));
      showToast('已刪除該筆照護紀錄');
    } catch (err) {
      showToast('刪除失敗：' + (err.message || '請稍後再試'));
    }
  };

  const openNewDogModal = () => {
    setEditingDog(null);
    setDogForm({ name: '', breed: '', room: '', owner_name: '', owner_phone_last4: '', care_notes: '' });
    setDogModalOpen(true);
  };

  const openEditDogModal = (dog) => {
    setEditingDog(dog);
    setDogForm({
      name: dog.name,
      breed: dog.breed,
      room: dog.room,
      owner_name: dog.owner_name,
      owner_phone_last4: dog.owner_phone_last4,
      care_notes: dog.care_notes || '',
    });
    setDogModalOpen(true);
  };

  const handleSaveDog = async (e) => {
    e.preventDefault();
    if (!dogForm.name.trim() || !dogForm.owner_name.trim() || !dogForm.owner_phone_last4.trim()) {
      return showToast('請填寫毛孩名字、飼主姓名與手機末四碼');
    }

    try {
      if (editingDog) {
        if (isSupabaseConfigured) {
          const { data, error } = await supabase
            .from('dogs')
            .update(dogForm)
            .eq('id', editingDog.id)
            .select()
            .single();
          if (error) throw error;
          setDogs((prev) => prev.map((d) => (d.id === editingDog.id ? data : d)));
        } else {
          setDogs((prev) => prev.map((d) => (d.id === editingDog.id ? { ...d, ...dogForm } : d)));
        }
        showToast('毛孩住宿資料已更新');
      } else {
        const payload = { ...dogForm, status: 'active', check_in_date: getLocalTodayStr() };
        if (isSupabaseConfigured) {
          const { data, error } = await supabase.from('dogs').insert(payload).select().single();
          if (error) throw error;
          setDogs((prev) => [...prev, data]);
          setSelectedDogId(data.id);
        } else {
          const created = { ...payload, id: `dog-${Date.now()}` };
          setDogs((prev) => [...prev, created]);
          setSelectedDogId(created.id);
        }
        showToast(`已新增住宿毛孩「${dogForm.name}」`);
      }
      setDogModalOpen(false);
    } catch (err) {
      showToast('儲存毛孩資料失敗：' + err.message);
    }
  };

  const handleArchiveDog = async (dog) => {
    if (!window.confirm(`確定要為「${dog.name}」辦理退房並永久封存照護紀錄嗎？`)) return;
    const today = getLocalTodayStr();
    try {
      if (isSupabaseConfigured) {
        const { error } = await supabase
          .from('dogs')
          .update({ status: 'archived', check_out_date: today })
          .eq('id', dog.id);
        if (error) throw error;
      }
      setDogs((prev) => prev.map((d) => (d.id === dog.id ? { ...d, status: 'archived', check_out_date: today } : d)));
      const nextActive = activeDogs.find((d) => d.id !== dog.id);
      if (nextActive) setSelectedDogId(nextActive.id);
      showToast(`「${dog.name}」已辦理退房並移入歷史封存庫`);
    } catch (err) {
      showToast('退房封存失敗：' + err.message);
    }
  };

  const handleExportReport = (dog) => {
    const dogLogs = [...logs.filter((l) => l.dog_id === dog.id)].sort((a, b) => {
      const dateDiff = (a.log_date || '').localeCompare(b.log_date || '');
      if (dateDiff !== 0) return dateDiff;
      return parsePeriodStartMinutes(a.period_time) - parsePeriodStartMinutes(b.period_time);
    });

    const lines = [
      '====================================================',
      '【狗宿喜 Dogs Comfort Zone — 正向低壓寵物旅館】',
      '住宿期間完整照護紀錄存證報告',
      '====================================================',
      `毛孩姓名：${dog.name}（${dog.breed}）`,
      `入住房號：${dog.room}`,
      `飼主資訊：${dog.owner_name}（驗證末四碼：${dog.owner_phone_last4}）`,
      `入住日期：${dog.check_in_date || '-'} / 退房日期：${dog.check_out_date || '住宿中'}`,
      `照護叮嚀：${dog.care_notes || '無'}`,
      `報告匯出時間：${new Date().toLocaleString('zh-TW')}`,
      '----------------------------------------------------',
      `共計 ${dogLogs.length} 筆照護紀錄（依日期與時段由早到晚排列）：`,
      '',
    ];

    dogLogs.forEach((l, idx) => {
      const peeStr = (l.pee_records || []).map((p, i) => `第${i + 1}次(${p})`).join('、') || '無';
      const poopStr = (l.poop_records || []).map((p, i) => `第${i + 1}次(${p})`).join('、') || '無';
      lines.push(`[#${idx + 1}] ${l.log_date} ${l.period_label}（${l.period_time}）`);
      lines.push(`    記錄照護員：${l.staff_name} | 系統寫入時間：${new Date(l.created_at).toLocaleString('zh-TW')}`);
      lines.push(`    活動狀態：${(l.activity_tags || []).join('、') || '-'}`);
      lines.push(`    吃飯狀況：${l.eat_status || '未填寫'}${l.eat_grams > 0 ? `（${l.eat_grams} g）` : '（依分裝回報）'}`);
      lines.push(`    喝水狀況：${l.drink_status || '未填寫'}${l.drink_ml > 0 ? `（${l.drink_ml} ml）` : '（依狀態回報）'}`);
      lines.push(`    尿尿紀錄：${peeStr}`);
      lines.push(`    大便紀錄：${poopStr}`);
      lines.push(`    特殊照護：${(l.special_care || []).join('、') || '無'}`);
      lines.push(`    照護員備註：${l.note || '無'}`);
      lines.push(`    附件圖影數量：${(l.media_files || []).length} 筆`);
      lines.push('');
    });

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `狗宿喜照護存證_${dog.name}_${dog.check_in_date || 'report'}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyLineShare = () => {
    if (!currentDog) return;
    const shareUrl = `${window.location.origin}${window.location.pathname}?owner=${currentDog.id}`;
    const eatSummary = todayStats.totalGrams > 0 ? `${todayStats.totalGrams} g` : '依分裝回報';
    const drinkSummary = todayStats.totalMl > 0 ? `${todayStats.totalMl} ml` : '依狀態回報';
    const msg = `🐾【狗宿喜 Dogs Comfort Zone】${currentDog.name}今日住宿日記更新囉！\n\n📊 今日照護摘要：\n🍚 進食累計：${eatSummary}\n💧 喝水累計：${drinkSummary}\n💦 尿尿 ${todayStats.totalPee} 次 / 💩 大便 ${todayStats.totalPoop} 次\n\n👉 點擊專屬連結查看照片影片與時間軸：\n${shareUrl}\n🔑 驗證密碼：您的手機末四碼`;
    navigator.clipboard.writeText(msg);
    showToast('已複製飼主專屬連結與 LINE 報平安訊息！');
  };

  if (viewMode === 'owner_public') {
    if (loadingData) {
      return <div className="min-h-screen flex items-center justify-center text-[#7C5E44] font-bold">載入毛孩住宿日記中...</div>;
    }
    if (!currentDog) {
      return <div className="min-h-screen flex items-center justify-center text-[#7C5E44] font-bold">找不到此毛孩的住宿日記連結</div>;
    }

    if (!ownerUnlocked) {
      return (
        <div className="min-h-screen bg-[#FAF7F2] flex flex-col items-center justify-center p-5">
          <div className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-sm border border-[#E8DFD3] text-center space-y-5">
            <div className="flex justify-center"><BrandLogo /></div>
            <div className="pt-2">
              <div className="w-14 h-14 rounded-full bg-[#F5EFE6] text-[#7C5E44] flex items-center justify-center mx-auto mb-3">
                <Lock className="w-6 h-6" />
              </div>
              <h2 className="text-lg font-extrabold text-[#4A3828]">{currentDog.name} 的專屬住宿日記</h2>
              <p className="text-xs text-[#8C6D53] mt-1">為保護毛孩隱私，請輸入飼主登記的手機號碼末四碼</p>
            </div>
            <div className="space-y-3">
              <input
                type="tel"
                maxLength={4}
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="請輸入 4 位數字"
                className="w-full text-center text-xl tracking-[0.4em] font-bold py-3 rounded-2xl border border-[#D8C8B4] bg-[#FAF7F2] focus:outline-none focus:border-[#7C5E44]"
              />
              {phoneError && <p className="text-xs text-rose-600 font-medium">{phoneError}</p>}
              <button
                type="button"
                onClick={() => {
                  if (phoneInput.trim() === currentDog.owner_phone_last4) {
                    setOwnerUnlocked(true);
                    setPhoneError('');
                  } else {
                    setPhoneError('手機末四碼不符，請重新確認');
                  }
                }}
                className="w-full py-3 rounded-2xl bg-[#7C5E44] text-white font-bold text-sm hover:bg-[#654B35] transition"
              >
                解鎖查看住宿日記
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-[#FAF7F2] pb-12">
        <header className="bg-white/90 backdrop-blur border-b border-[#E8DFD3] sticky top-0 z-20 px-4 py-3">
          <div className="max-w-lg mx-auto flex items-center justify-between">
            <BrandLogo />
            <span className="text-[11px] px-2.5 py-1 rounded-full bg-[#F5EFE6] text-[#7C5E44] font-bold">
              飼主專屬日記
            </span>
          </div>
        </header>
        <main className="max-w-lg mx-auto p-4 space-y-5">
          <OwnerTimelineView
            dog={currentDog}
            logs={currentDogLogs}
            sortOrder="asc"
            enableDateFilter
            onOpenLightbox={(items, index) => setLightbox({ open: true, items, index })}
          />
        </main>
        <LightboxModal lightbox={lightbox} onClose={() => setLightbox({ ...lightbox, open: false })} setLightbox={setLightbox} />
      </div>
    );
  }

  if (isSupabaseConfigured && !staffUser) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex flex-col items-center justify-center p-5">
        <div className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-sm border border-[#E8DFD3] space-y-5">
          <div className="flex justify-center"><BrandLogo /></div>
          <div className="text-center">
            <h1 className="text-base font-extrabold text-[#4A3828]">員工照護系統登入</h1>
            <p className="text-xs text-[#8C6D53] mt-1">登入後將自動綁定您的姓名作為照護記錄者</p>
          </div>
          <form onSubmit={handleStaffLogin} className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-[#5C4938] mb-1">員工 Email 帳號</label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="staff@dogscomfort.tw"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D8C8B4] bg-[#FAF7F2] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#5C4938] mb-1">登入密碼</label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D8C8B4] bg-[#FAF7F2] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#5C4938] mb-1">顯示照護員姓名（選填）</label>
              <input
                type="text"
                value={loginStaffName}
                onChange={(e) => setLoginStaffName(e.target.value)}
                placeholder="例如：林小美"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D8C8B4] bg-[#FAF7F2] text-sm"
              />
            </div>
            {authError && <p className="text-xs text-rose-600">{authError}</p>}
            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-3 rounded-2xl bg-[#7C5E44] text-white font-bold text-sm hover:bg-[#654B35] transition"
            >
              {authLoading ? '登入中...' : '登入照護系統'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF7F2] pb-20">
      {toastMsg && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-[#4A3828] text-white text-xs font-bold px-4 py-2.5 rounded-full shadow-lg flex items-center gap-2 max-w-[92vw]">
          <CheckCircle2 className="w-4 h-4 text-[#F8EBC8] shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      <header className="bg-white/95 backdrop-blur border-b border-[#E8DFD3] sticky top-0 z-30">
        <div className="max-w-xl mx-auto px-4 py-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <BrandLogo />
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F5EFE6] text-[#4A3828] text-xs font-bold">
                <span className="w-2 h-2 rounded-full bg-[#6B8E78]" />
                <span>{staffUser?.name}</span>
              </div>
              {isSupabaseConfigured && (
                <button
                  type="button"
                  onClick={handleStaffLogout}
                  title="登出"
                  className="p-1.5 rounded-full text-[#8C6D53] hover:bg-[#F5EFE6]"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {!isSupabaseConfigured && (
            <div className="text-[11px] bg-[#F7ECEA] text-[#9E5B53] px-3 py-1.5 rounded-xl flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>目前尚未填入 Supabase 環境變數，正以本機展示模式運作。</span>
            </div>
          )}

          <div className="grid grid-cols-3 gap-1.5 bg-[#F2ECE1] p-1 rounded-2xl">
            <button
              type="button"
              onClick={() => setViewMode('staff')}
              className={`py-2 rounded-xl text-xs font-bold transition ${
                viewMode === 'staff' ? 'bg-white text-[#4A3828] shadow-sm' : 'text-[#8C6D53]'
              }`}
            >
              員工回報端
            </button>
            <button
              type="button"
              onClick={() => setViewMode('owner_preview')}
              className={`py-2 rounded-xl text-xs font-bold transition ${
                viewMode === 'owner_preview' ? 'bg-white text-[#4A3828] shadow-sm' : 'text-[#8C6D53]'
              }`}
            >
              飼主日記預覽
            </button>
            <button
              type="button"
              onClick={() => setViewMode('archive')}
              className={`py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 ${
                viewMode === 'archive' ? 'bg-white text-[#4A3828] shadow-sm' : 'text-[#8C6D53]'
              }`}
            >
              <span>歷史封存</span>
              <span className="px-1.5 py-0.2 rounded-full bg-[#E3D7C6] text-[10px]">{archivedDogs.length}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-xl mx-auto p-4 space-y-4">
        {viewMode !== 'archive' && (
          <section className="bg-white rounded-3xl p-4 border border-[#E8DFD3] shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-[#8C6D53]">目前住宿毛孩名單（{activeDogs.length} 位）</span>
              <button
                type="button"
                onClick={openNewDogModal}
                className="text-xs px-3 py-1 rounded-full bg-[#7C5E44] text-white font-bold flex items-center gap-1 hover:bg-[#654B35]"
              >
                <Plus className="w-3.5 h-3.5" /> 新增毛孩
              </button>
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1">
              {activeDogs.map((dog) => {
                const active = currentDog?.id === dog.id;
                return (
                  <button
                    key={dog.id}
                    type="button"
                    onClick={() => setSelectedDogId(dog.id)}
                    className={`shrink-0 px-3.5 py-2 rounded-2xl border text-left transition ${
                      active
                        ? 'bg-[#7C5E44] text-white border-[#7C5E44] shadow-sm'
                        : 'bg-[#FAF7F2] text-[#4A3828] border-[#E3D7C6] hover:bg-[#F2ECE1]'
                    }`}
                  >
                    <div className="text-sm font-extrabold">{dog.name}</div>
                    <div className={`text-[10px] ${active ? 'text-[#F8EBC8]' : 'text-[#8C6D53]'}`}>
                      {dog.room} · {dog.breed}
                    </div>
                  </button>
                );
              })}
            </div>

            {currentDog && (
              <div className="p-3 rounded-2xl bg-[#FAF7F2] border border-[#EAE0D2] flex items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-extrabold text-[#4A3828]">{currentDog.name}</span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#EFE7DC] text-[#7C5E44] font-bold">
                      飼主：{currentDog.owner_name}（末四碼 {currentDog.owner_phone_last4}）
                    </span>
                  </div>
                  <p className="text-xs text-[#6E5641] leading-relaxed">
                    📋 照護叮嚀：{currentDog.care_notes || '無特殊叮嚀'}
                  </p>
                </div>
                <div className="flex flex-col gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditDogModal(currentDog)}
                    className="text-[11px] px-2.5 py-1 rounded-lg bg-white border border-[#D8C8B4] text-[#7C5E44] font-bold hover:bg-[#F5EFE6]"
                  >
                    編輯資料
                  </button>
                  <button
                    type="button"
                    onClick={() => handleArchiveDog(currentDog)}
                    className="text-[11px] px-2.5 py-1 rounded-lg bg-[#F7ECEA] text-[#9E5B53] font-bold hover:bg-[#F0DCD9]"
                  >
                    辦理退房
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {viewMode === 'staff' && currentDog && (
          <form onSubmit={handleSubmitLog} className="space-y-4">
            {/* 1. 照護時段選擇 */}
            <section className="bg-white rounded-3xl p-4 border border-[#E8DFD3] shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold text-[#4A3828] flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#7C5E44]" /> 1. 選擇照護時段
                </h2>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setManagingPeriods(!managingPeriods);
                      setShowCustomPeriodForm(false);
                    }}
                    className={`text-xs px-2.5 py-1 rounded-full font-medium transition ${
                      managingPeriods
                        ? 'bg-[#7C5E44] text-white'
                        : 'bg-[#EFE7DC] text-[#7C5E44] hover:bg-[#E5D9C8]'
                    }`}
                  >
                    {managingPeriods ? '完成編輯' : '管理時段'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowCustomPeriodForm(!showCustomPeriodForm);
                      setManagingPeriods(false);
                    }}
                    className={`text-xs px-3 py-1 rounded-full font-bold transition ${
                      showCustomPeriodForm
                        ? 'bg-[#C98A82] text-white'
                        : 'bg-[#F7ECEA] text-[#9E5B53] hover:bg-[#F0DCD9]'
                    }`}
                  >
                    + 自訂時段
                  </button>
                </div>
              </div>

              {managingPeriods ? (
                <div className="p-3 rounded-2xl bg-[#F9F5EE] border border-[#E3D7C6] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#8C6D53]">可修改各時段的名稱與時間（儲存後同步所有員工）：</span>
                    <button
                      type="button"
                      onClick={handleResetDefaultPeriods}
                      className="text-[11px] px-2.5 py-1 rounded-lg bg-white border border-[#D8C8B4] text-[#7C5E44] font-bold flex items-center gap-1 hover:bg-[#EFE7DC] shrink-0"
                    >
                      <RotateCcw className="w-3 h-3" /> 還原預設 6 時段
                    </button>
                  </div>
                  {periods.map((p) => (
                    <div key={p.id} className="bg-white p-2.5 rounded-xl border border-[#EAE0D2] flex items-center justify-between gap-2">
                      {editingPeriodId === p.id ? (
                        <div
