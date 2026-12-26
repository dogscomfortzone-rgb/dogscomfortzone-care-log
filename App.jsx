import React, { useState, useEffect, useMemo } from 'react';
import logoImg from './logo.jpg';
import { supabase, isSupabaseConfigured } from './supabaseClient';
import {
  Camera, Plus, Trash2, Edit3, Check, X, Lock,
  Archive, Download, LogOut, Clock, Utensils, Droplets,
  ChevronLeft, ChevronRight, AlertCircle, CheckCircle2, Copy, Calendar, RotateCcw
} from 'lucide-react';

const MAX_PHOTOS_PER_LOG = 5;
const MAX_IMAGE_SIZE_MB = 2;

// 瀏覽器端照片自動壓縮（最長邊 1280px、JPEG 品質 0.72；非圖片直接拒絕）
function compressImageFile(file, maxDimension = 1280, quality = 0.72) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('目前僅開放上傳照片，影片請改由官方 LINE 傳送。'));
      return;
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
      src={logoImg}
      alt="狗宿喜 DOGS COMFORT ZONE"
      className="h-14 w-auto object-contain mix-blend-multiply"
    />
  </div>
);

// 時段改為純標籤，實際時間範圍由個別紀錄填寫
const DEFAULT_PERIODS = [
  { id: 'p1', label: '早上吃飯', isMeal: true },
  { id: 'p2', label: '早上散步', isMeal: false },
  { id: 'p3', label: '中午互動', isMeal: false },
  { id: 'p4', label: '下午散步', isMeal: false },
  { id: 'p5', label: '晚餐吃飯', isMeal: true },
  { id: 'p6', label: '睡前散步', isMeal: false },
];

const DEFAULT_ACTIVITY_TAGS = ['精神超好', '開心搖尾巴', '安穩休息睡覺', '主動找人撒嬌', '跟夥伴玩得很開心', '稍微有點想家', '低壓適應良好'];
const DEFAULT_EAT_STATUSES = ['全吃光', '剩一點點', '吃一半', '沒吃', '餵藥完成'];
const DEFAULT_DRINK_STATUSES = ['正常喝水', '喝很多', '喝很少', '未喝水'];
const DEFAULT_SPECIAL_CARES = ['擦藥', '點眼藥', '餵保健品', '清耳朵', '擦腳腳梳毛', '環境減壓安撫'];
const DEFAULT_DAYCARE_ASSESSMENTS = [
  '秒融入環境',
  '需緩衝 15 分鐘',
  '獨處較安心',
  '可短暫伴遊',
  '易過度興奮',
  '能定點趴睡',
  '淺眠易醒',
  '低壓警戒',
];
const DEFAULT_WALK_ASSESSMENTS = [
  '穩定隨行',
  '好奇嗅聞放鬆',
  '略為緊張拉扯',
  '對人/車警戒',
  '遇狗可保持距離',
  '需減壓慢走',
];
const DEFAULT_SNACK_STATUSES = ['有吃零食', '未吃零食', '主動討吃', '需安撫才吃'];
const DEFAULT_REST_STATUSES = ['安穩熟睡', '定點趴休', '淺眠易醒', '稍微焦慮走動', '尚未休息'];
const DAYCARE_HOUR_PRESETS = [2, 4, 6, 8];
const BOARDING_READY_VALUE = -1; // -1 代表「可住宿」，相容原本 Supabase 的 numeric 欄位

function formatSuggestedNext(val) {
  if (val === null || val === undefined || val === '') return '';
  const num = Number(val);
  if (num === BOARDING_READY_VALUE) return '可住宿';
  return `${num} 小時`;
}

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
    service_type: 'boarding',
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

function getCurrentTimeStr() {
  const d = new Date();
  const h = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${h}:${min}`;
}

function getCurrentTimeRange() {
  const start = getCurrentTimeStr();
  const [h, m] = start.split(':').map(Number);
  const endTotal = (h * 60 + m + 30) % (24 * 60);
  const end = `${String(Math.floor(endTotal / 60)).padStart(2, '0')}:${String(endTotal % 60).padStart(2, '0')}`;
  return { start, end };
}

function formatTimeRange(start, end) {
  const s = (start || '').trim();
  const e = (end || '').trim();
  if (s && e) return `${s} - ${e}`;
  return s || e || '';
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
  const [daycareAssessmentOptions, setDaycareAssessmentOptions] = useState(DEFAULT_DAYCARE_ASSESSMENTS);
  const [walkAssessmentOptions, setWalkAssessmentOptions] = useState(DEFAULT_WALK_ASSESSMENTS);
  const [snackStatusOptions, setSnackStatusOptions] = useState(DEFAULT_SNACK_STATUSES);
  const [restStatusOptions, setRestStatusOptions] = useState(DEFAULT_REST_STATUSES);

  const initialRange = getCurrentTimeRange();
  const [selectedPeriodId, setSelectedPeriodId] = useState('p1');
  const [periodStartTime, setPeriodStartTime] = useState(initialRange.start);
  const [periodEndTime, setPeriodEndTime] = useState(initialRange.end);
  const [showCustomPeriodForm, setShowCustomPeriodForm] = useState(false);
  const [customPeriodName, setCustomPeriodName] = useState('');
  const [saveCustomPeriod, setSaveCustomPeriod] = useState(true);

  const [managingPeriods, setManagingPeriods] = useState(false);
  const [editingPeriodId, setEditingPeriodId] = useState(null);
  const [editingPeriodLabel, setEditingPeriodLabel] = useState('');

  const [selectedActivities, setSelectedActivities] = useState(['精神超好']);
  const [eatStatus, setEatStatus] = useState('');
  const [eatGrams, setEatGrams] = useState('');
  const [drinkStatus, setDrinkStatus] = useState('');
  const [drinkMl, setDrinkMl] = useState('');
  const [snackStatus, setSnackStatus] = useState('');
  const [restStatus, setRestStatus] = useState('');
  const [peeRecords, setPeeRecords] = useState([]);
  const [poopRecords, setPoopRecords] = useState([]);
  const [selectedSpecials, setSelectedSpecials] = useState([]);
  const [daycareAssessments, setDaycareAssessments] = useState([]);
  const [walkAssessments, setWalkAssessments] = useState([]);
  const [suggestedNextHours, setSuggestedNextHours] = useState('');
  const [note, setNote] = useState('');
  const [pendingFiles, setPendingFiles] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  const [editingLog, setEditingLog] = useState(null);
  const [editForm, setEditForm] = useState(null);
  const [editPendingFiles, setEditPendingFiles] = useState([]);
  const [savingEdit, setSavingEdit] = useState(false);

  const [dogModalOpen, setDogModalOpen] = useState(false);
  const [dogModalTab, setDogModalTab] = useState('new'); // 'new' | 'existing'
  const [existingSearch, setExistingSearch] = useState('');
  const [editingDog, setEditingDog] = useState(null);
  const [dogForm, setDogForm] = useState({
    name: '',
    breed: '',
    room: '',
    owner_name: '',
    owner_phone_last4: '',
    care_notes: '',
    service_type: 'boarding',
    last_daycare_assessment: [],
    last_walk_assessment: [],
    last_suggested_hours: null,
    last_daycare_date: '',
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
          if (row.id === 'daycare_assessments' && Array.isArray(row.option_value) && row.option_value.length > 0) {
            setDaycareAssessmentOptions(row.option_value);
          }
          if (row.id === 'walk_assessments' && Array.isArray(row.option_value) && row.option_value.length > 0) {
            setWalkAssessmentOptions(row.option_value);
          }
          if (row.id === 'snack_statuses' && Array.isArray(row.option_value) && row.option_value.length > 0) {
            setSnackStatusOptions(row.option_value);
          }
          if (row.id === 'rest_statuses' && Array.isArray(row.option_value) && row.option_value.length > 0) {
            setRestStatusOptions(row.option_value);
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
      p.id === id ? { ...p, label: editingPeriodLabel.trim() } : p
    );
    setPeriods(updated);
    syncCustomOption('periods', updated);
    setEditingPeriodId(null);
    showToast('照護時段標籤已更新並同步');
  };

  const handleDeletePeriod = (id) => {
    if (periods.length <= 1) return showToast('至少需保留一個照護時段');
    const updated = periods.filter((p) => p.id !== id);
    setPeriods(updated);
    syncCustomOption('periods', updated);
    if (selectedPeriodId === id && updated[0]) {
      setSelectedPeriodId(updated[0].id);
    }
    showToast('已移除該時段標籤');
  };

  const handleResetDefaultPeriods = () => {
    setPeriods(DEFAULT_PERIODS);
    setSelectedPeriodId(DEFAULT_PERIODS[0].id);
    syncCustomOption('periods', DEFAULT_PERIODS);
    showToast('已還原預設 6 個照護時段標籤！');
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

  // 依「毛孩名字 + 飼主末四碼」整理不重複的歷史毛孩清單，方便在「新增毛孩」直接選取
  const uniquePreviousDogs = useMemo(() => {
    const map = new Map();
    const sorted = [...dogs].sort((a, b) =>
      String(b.created_at || b.check_in_date || '').localeCompare(String(a.created_at || a.check_in_date || ''))
    );
    sorted.forEach((d) => {
      const key = `${(d.name || '').trim()}_${(d.owner_phone_last4 || '').trim()}`;
      if (!map.has(key)) {
        map.set(key, d);
      }
    });
    return Array.from(map.values());
  }, [dogs]);

  const filteredPreviousDogs = useMemo(() => {
    const q = existingSearch.trim().toLowerCase();
    if (!q) return uniquePreviousDogs;
    return uniquePreviousDogs.filter(
      (d) =>
        (d.name || '').toLowerCase().includes(q) ||
        (d.owner_name || '').toLowerCase().includes(q) ||
        (d.owner_phone_last4 || '').includes(q)
    );
  }, [uniquePreviousDogs, existingSearch]);

  const currentDog = useMemo(
    () => dogs.find((d) => d.id === (publicDogId || selectedDogId)) || activeDogs[0] || dogs[0],
    [dogs, selectedDogId, publicDogId, activeDogs]
  );

  // 僅抓「此次住宿/安親（同一個 dog_id）」的紀錄，不混入過去住宿的照片，最省流量
  const currentDogLogs = useMemo(
    () => (currentDog ? logs.filter((l) => l.dog_id === currentDog.id) : []),
    [logs, currentDog]
  );

  // 上次安親評估摘要（純文字，不佔照片流量）
  const lastDaycareSummary = useMemo(() => {
    if (!currentDog) return null;
    const fromLog = currentDogLogs.find(
      (l) =>
        (Array.isArray(l.daycare_assessment) && l.daycare_assessment.length > 0) ||
        (Array.isArray(l.walk_assessment) && l.walk_assessment.length > 0) ||
        l.suggested_next_hours
    );
    if (fromLog) {
      return {
        date: fromLog.log_date || fromLog.created_at?.slice(0, 10),
        assessments: Array.isArray(fromLog.daycare_assessment) ? fromLog.daycare_assessment : [],
        walks: Array.isArray(fromLog.walk_assessment) ? fromLog.walk_assessment : [],
        hours: fromLog.suggested_next_hours,
        note: fromLog.note || '',
      };
    }
    if (
      (Array.isArray(currentDog.last_daycare_assessment) && currentDog.last_daycare_assessment.length > 0) ||
      (Array.isArray(currentDog.last_walk_assessment) && currentDog.last_walk_assessment.length > 0) ||
      currentDog.last_suggested_hours
    ) {
      return {
        date: currentDog.last_daycare_date || '',
        assessments: currentDog.last_daycare_assessment || [],
        walks: currentDog.last_walk_assessment || [],
        hours: currentDog.last_suggested_hours,
        note: '',
      };
    }
    return null;
  }, [currentDog, currentDogLogs]);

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
    const rejectedVideos = [];

    rawFiles.forEach((file) => {
      const isVideo = file.type?.startsWith('video/') || file.type?.startsWith('video');
      const isImage = file.type?.startsWith('image/');

      if (isVideo || !isImage) {
        rejectedVideos.push(file.name);
        return;
      }

      accepted.push({
        file,
        type: 'image',
        previewUrl: URL.createObjectURL(file),
      });
    });

    if (rejectedVideos.length > 0) {
      alert(
        `目前系統僅開放上傳照片，以下檔案已略過（短片請改由官方 LINE 傳送）：\n${rejectedVideos.join('\n')}`
      );
    }

    return accepted;
  };

  const handleFileSelect = (e) => {
    const files = Array.from(e.target.files || []);
    const currentCount = Array.isArray(pendingFiles) ? pendingFiles.length : 0;
    const remainingSlots = MAX_PHOTOS_PER_LOG - currentCount;

    if (remainingSlots <= 0) {
      alert(`每個時刻最多只能上傳 ${MAX_PHOTOS_PER_LOG} 張照片喔！`);
      e.target.value = '';
      return;
    }

    const imageFiles = files.filter((file) => {
      if (!file.type || !file.type.startsWith('image/')) {
        alert(`目前僅開放上傳照片，影片「${file.name}」請改由官方 LINE 傳送。`);
        return false;
      }
      return true;
    });

    if (imageFiles.length === 0) {
      e.target.value = '';
      return;
    }

    let filesToPrepare = imageFiles;
    if (imageFiles.length > remainingSlots) {
      alert(`每個時刻最多 ${MAX_PHOTOS_PER_LOG} 張照片，目前還可加入 ${remainingSlots} 張，將只保留前 ${remainingSlots} 張。`);
      filesToPrepare = imageFiles.slice(0, remainingSlots);
    }

    const accepted = prepareSelectedFiles(filesToPrepare);
    if (accepted.length > 0) {
      setPendingFiles((prev) => [...prev, ...accepted].slice(0, MAX_PHOTOS_PER_LOG));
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
        const ext = fileToUpload.name.split('.').pop() || 'jpg';
        const filePath = `${dogId}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
        const { error: upErr } = await supabase.storage.from('pet-media').upload(filePath, fileToUpload);
        if (upErr) throw upErr;
        const { data: pubUrl } = supabase.storage.from('pet-media').getPublicUrl(filePath);
        uploaded.push({ url: pubUrl.publicUrl, type: 'image' });
      } else {
        uploaded.push({ url: item.previewUrl, type: 'image' });
      }
    }
    return uploaded;
  };

  const handleSubmitLog = async (e) => {
    e.preventDefault();
    if (!currentDog) return showToast('請先新增或選擇一隻毛孩');
    setSubmitting(true);

    try {
      let periodLabel = '';
      if (showCustomPeriodForm) {
        if (!customPeriodName.trim()) {
          setSubmitting(false);
          return showToast('請輸入自訂時段名稱');
        }
        periodLabel = customPeriodName.trim();
        if (saveCustomPeriod) {
          const newP = { id: `p-${Date.now()}`, label: periodLabel, isMeal: true };
          const updatedPeriods = [...periods, newP];
          setPeriods(updatedPeriods);
          syncCustomOption('periods', updatedPeriods);
          setSelectedPeriodId(newP.id);
        }
      } else {
        const pObj = periods.find((p) => p.id === selectedPeriodId) || periods[0] || DEFAULT_PERIODS[0];
        periodLabel = pObj.label;
      }

      const fallbackRange = getCurrentTimeRange();
      const periodTime = formatTimeRange(
        periodStartTime || fallbackRange.start,
        periodEndTime || fallbackRange.end
      );

      const uploadedMedia = await uploadMediaItems(currentDog.id, pendingFiles.slice(0, MAX_PHOTOS_PER_LOG));
      const serviceType = currentDog.service_type || 'boarding';
      const parsedHours = suggestedNextHours !== '' ? Number(suggestedNextHours) : null;

      const newRecord = {
        dog_id: currentDog.id,
        service_type: serviceType,
        period_label: periodLabel,
        period_time: periodTime,
        log_date: getLocalTodayStr(),
        staff_name: staffUser?.name || '值班照護員',
        activity_tags: selectedActivities,
        eat_status: eatStatus,
        eat_grams: Number(eatGrams) || 0,
        drink_status: drinkStatus,
        drink_ml: Number(drinkMl) || 0,
        snack_status: snackStatus,
        rest_status: restStatus,
        pee_records: peeRecords,
        poop_records: poopRecords,
        special_care: selectedSpecials,
        daycare_assessment: serviceType === 'daycare' ? daycareAssessments : [],
        walk_assessment: serviceType === 'daycare' ? walkAssessments : [],
        suggested_next_hours: serviceType === 'daycare' ? parsedHours : null,
        note: note.trim(),
        media_files: uploadedMedia,
      };

      if (isSupabaseConfigured) {
        const { data, error } = await supabase.from('care_logs').insert(newRecord).select().single();
        if (error) throw error;
        setLogs((prev) => [data, ...prev]);

        if (
          serviceType === 'daycare' &&
          (daycareAssessments.length > 0 || walkAssessments.length > 0 || parsedHours !== null)
        ) {
          const dogUpdate = {
            last_daycare_assessment: daycareAssessments,
            last_walk_assessment: walkAssessments,
            last_suggested_hours: parsedHours,
            last_daycare_date: getLocalTodayStr(),
          };
          await supabase.from('dogs').update(dogUpdate).eq('id', currentDog.id);
          setDogs((prev) => prev.map((d) => (d.id === currentDog.id ? { ...d, ...dogUpdate } : d)));
        }
      } else {
        setLogs((prev) => [{ ...newRecord, id: `log-${Date.now()}`, created_at: new Date().toISOString() }, ...prev]);
        if (
          serviceType === 'daycare' &&
          (daycareAssessments.length > 0 || walkAssessments.length > 0 || parsedHours !== null)
        ) {
          setDogs((prev) =>
            prev.map((d) =>
              d.id === currentDog.id
                ? {
                    ...d,
                    last_daycare_assessment: daycareAssessments,
                    last_walk_assessment: walkAssessments,
                    last_suggested_hours: parsedHours,
                    last_daycare_date: getLocalTodayStr(),
                  }
                : d
            )
          );
        }
      }

      setEatStatus('');
      setEatGrams('');
      setDrinkStatus('');
      setDrinkMl('');
      setSnackStatus('');
      setRestStatus('');
      setPeeRecords([]);
      setPoopRecords([]);
      setSelectedSpecials([]);
      setDaycareAssessments([]);
      setWalkAssessments([]);
      setSuggestedNextHours('');
      setNote('');
      setPendingFiles([]);
      setShowCustomPeriodForm(false);
      setCustomPeriodName('');
      const nextRange = getCurrentTimeRange();
      setPeriodStartTime(nextRange.start);
      setPeriodEndTime(nextRange.end);
      showToast(`已成功送出「${currentDog.name}」的照護紀錄！`);
    } catch (err) {
      console.error(err);
      const msg = err.message || '';
      if (msg.includes('maximum allowed size')) {
        showToast(`送出失敗：照片超過雲端 ${MAX_IMAGE_SIZE_MB}MB 上限，請重新選取`);
      } else {
        showToast('送出失敗：' + (msg || '請確認儲存桶權限或資料庫欄位'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  // 開啟修改已送出照護紀錄彈窗
  const openEditLogModal = (log) => {
    setEditingLog(log);
    setEditPendingFiles([]);
    const parts = String(log.period_time || '').split(/\s*[-~～]\s*/);
    setEditForm({
      log_date: log.log_date || getLocalTodayStr(),
      period_label: log.period_label || '',
      period_start_time: parts[0] || '',
      period_end_time: parts[1] || '',
      activity_tags: Array.isArray(log.activity_tags) ? [...log.activity_tags] : [],
      eat_status: log.eat_status || '',
      eat_grams: log.eat_grams ? String(log.eat_grams) : '',
      drink_status: log.drink_status || '',
      drink_ml: log.drink_ml ? String(log.drink_ml) : '',
      snack_status: log.snack_status || '',
      rest_status: log.rest_status || '',
      pee_records: Array.isArray(log.pee_records) ? [...log.pee_records] : [],
      poop_records: Array.isArray(log.poop_records) ? [...log.poop_records] : [],
      special_care: Array.isArray(log.special_care) ? [...log.special_care] : [],
      daycare_assessment: Array.isArray(log.daycare_assessment) ? [...log.daycare_assessment] : [],
      walk_assessment: Array.isArray(log.walk_assessment) ? [...log.walk_assessment] : [],
      suggested_next_hours:
        log.suggested_next_hours !== null && log.suggested_next_hours !== undefined
          ? String(log.suggested_next_hours)
          : '',
      note: log.note || '',
      media_files: Array.isArray(log.media_files) ? [...log.media_files] : [],
    });
  };

  const handleEditFileSelect = (e) => {
    const files = Array.from(e.target.files || []);
    const existingCount = editForm?.media_files?.length || 0;
    const currentCount = existingCount + editPendingFiles.length;
    const remainingSlots = MAX_PHOTOS_PER_LOG - currentCount;

    if (remainingSlots <= 0) {
      alert(`每個時刻最多只能保留 ${MAX_PHOTOS_PER_LOG} 張照片喔！`);
      e.target.value = '';
      return;
    }

    const imageFiles = files.filter((file) => {
      if (!file.type || !file.type.startsWith('image/')) {
        alert(`目前僅開放上傳照片，影片「${file.name}」請改由官方 LINE 傳送。`);
        return false;
      }
      return true;
    });

    if (imageFiles.length === 0) {
      e.target.value = '';
      return;
    }

    let filesToPrepare = imageFiles;
    if (imageFiles.length > remainingSlots) {
      alert(`每個時刻最多 ${MAX_PHOTOS_PER_LOG} 張照片，目前還可補傳 ${remainingSlots} 張，將只保留前 ${remainingSlots} 張。`);
      filesToPrepare = imageFiles.slice(0, remainingSlots);
    }

    const accepted = prepareSelectedFiles(filesToPrepare);
    if (accepted.length > 0) {
      setEditPendingFiles((prev) => [...prev, ...accepted].slice(0, Math.max(0, MAX_PHOTOS_PER_LOG - existingCount)));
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
      const existingMedia = (editForm.media_files || []).slice(0, MAX_PHOTOS_PER_LOG);
      const remainingSlots = Math.max(0, MAX_PHOTOS_PER_LOG - existingMedia.length);
      const newlyUploaded = await uploadMediaItems(editingLog.dog_id, editPendingFiles.slice(0, remainingSlots));
      const mergedMedia = [...existingMedia, ...newlyUploaded].slice(0, MAX_PHOTOS_PER_LOG);
      const parsedHours = editForm.suggested_next_hours !== '' ? Number(editForm.suggested_next_hours) : null;
      const formattedRange = formatTimeRange(editForm.period_start_time, editForm.period_end_time);

      const updatedFields = {
        log_date: editForm.log_date || editingLog.log_date,
        period_label: editForm.period_label.trim() || editingLog.period_label,
        period_time: formattedRange || editingLog.period_time,
        activity_tags: editForm.activity_tags,
        eat_status: editForm.eat_status,
        eat_grams: Number(editForm.eat_grams) || 0,
        drink_status: editForm.drink_status,
        drink_ml: Number(editForm.drink_ml) || 0,
        snack_status: editForm.snack_status || '',
        rest_status: editForm.rest_status || '',
        pee_records: editForm.pee_records,
        poop_records: editForm.poop_records,
        special_care: editForm.special_care,
        daycare_assessment: editForm.daycare_assessment || [],
        walk_assessment: editForm.walk_assessment || [],
        suggested_next_hours: parsedHours,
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
      showToast('照護紀錄、排泄狀態與照片已更新！');
    } catch (err) {
      const msg = err.message || '';
      if (msg.includes('maximum allowed size')) {
        showToast(`修改失敗：照片超過雲端 ${MAX_IMAGE_SIZE_MB}MB 上限，請重新選取`);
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
    setDogModalTab('new');
    setExistingSearch('');
    setDogForm({
      name: '',
      breed: '',
      room: '',
      owner_name: '',
      owner_phone_last4: '',
      care_notes: '',
      service_type: 'boarding',
      last_daycare_assessment: [],
      last_walk_assessment: [],
      last_suggested_hours: null,
      last_daycare_date: '',
    });
    setDogModalOpen(true);
  };

  // 點選既有毛孩後，自動帶入基本資料與上次安親評估（純文字），存檔會建立全新一筆入住/安親
  const handleSelectExistingDog = (dog) => {
    setDogForm({
      name: dog.name || '',
      breed: dog.breed || '',
      room: dog.room || '',
      owner_name: dog.owner_name || '',
      owner_phone_last4: dog.owner_phone_last4 || '',
      care_notes: dog.care_notes || '',
      service_type: dog.service_type || 'boarding',
      last_daycare_assessment: dog.last_daycare_assessment || [],
      last_walk_assessment: dog.last_walk_assessment || [],
      last_suggested_hours: dog.last_suggested_hours ?? null,
      last_daycare_date: dog.last_daycare_date || '',
    });
    setDogModalTab('new');
    showToast(`已帶入「${dog.name}」資料，確認安親/住宿與房號後儲存即可！`);
  };

  const openEditDogModal = (dog) => {
    setEditingDog(dog);
    setDogModalTab('new');
    setDogForm({
      name: dog.name,
      breed: dog.breed,
      room: dog.room,
      owner_name: dog.owner_name,
      owner_phone_last4: dog.owner_phone_last4,
      care_notes: dog.care_notes || '',
      service_type: dog.service_type || 'boarding',
      last_daycare_assessment: dog.last_daycare_assessment || [],
      last_walk_assessment: dog.last_walk_assessment || [],
      last_suggested_hours: dog.last_suggested_hours ?? null,
      last_daycare_date: dog.last_daycare_date || '',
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
        const updatePayload = {
          name: dogForm.name.trim(),
          breed: dogForm.breed.trim(),
          room: dogForm.room.trim(),
          owner_name: dogForm.owner_name.trim(),
          owner_phone_last4: dogForm.owner_phone_last4.trim(),
          care_notes: dogForm.care_notes.trim(),
          service_type: dogForm.service_type || 'boarding',
        };
        if (isSupabaseConfigured) {
          const { data, error } = await supabase
            .from('dogs')
            .update(updatePayload)
            .eq('id', editingDog.id)
            .select()
            .single();
          if (error) throw error;
          setDogs((prev) => prev.map((d) => (d.id === editingDog.id ? data : d)));
        } else {
          setDogs((prev) => prev.map((d) => (d.id === editingDog.id ? { ...d, ...updatePayload } : d)));
        }
        showToast('毛孩資料已更新');
      } else {
        // 一律建立全新一筆 dogs 入住紀錄（新 id），確保本次連結只會顯示此次住宿/安親資料，最省流量
        const payload = {
          name: dogForm.name.trim(),
          breed: dogForm.breed.trim(),
          room: dogForm.room.trim(),
          owner_name: dogForm.owner_name.trim(),
          owner_phone_last4: dogForm.owner_phone_last4.trim(),
          care_notes: dogForm.care_notes.trim(),
          service_type: dogForm.service_type || 'boarding',
          last_daycare_assessment: dogForm.last_daycare_assessment || [],
          last_walk_assessment: dogForm.last_walk_assessment || [],
          last_suggested_hours: dogForm.last_suggested_hours ?? null,
          last_daycare_date: dogForm.last_daycare_date || '',
          status: 'active',
          check_in_date: getLocalTodayStr(),
        };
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
        showToast(`已建立「${dogForm.name}」本次${dogForm.service_type === 'daycare' ? '安親' : '住宿'}資料！`);
      }
      setDogModalOpen(false);
    } catch (err) {
      showToast('儲存毛孩資料失敗：' + err.message);
    }
  };

  const handleArchiveDog = async (dog) => {
    const label = dog.service_type === 'daycare' ? '離館結束安親' : '辦理退房';
    if (!window.confirm(`確定要為「${dog.name}」${label}並封存此次紀錄嗎？（下次可從「新增毛孩 → 選擇既有毛孩」快速帶入）`)) return;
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
      showToast(`「${dog.name}」已移入歷史封存存證庫！`);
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
      '完整照護紀錄存證報告',
      '====================================================',
      `毛孩姓名：${dog.name}（${dog.breed}）`,
      `服務類型：${dog.service_type === 'daycare' ? '安親' : '住宿'}`,
      `入住房號：${dog.room}`,
      `飼主資訊：${dog.owner_name}（驗證末四碼：${dog.owner_phone_last4}）`,
      `入住日期：${dog.check_in_date || '-'} / 退房日期：${dog.check_out_date || '在館中'}`,
      `照護叮嚀：${dog.care_notes || '無'}`,
      `報告匯出時間：${new Date().toLocaleString('zh-TW')}`,
      '----------------------------------------------------',
      `共計 ${dogLogs.length} 筆照護紀錄（依日期與時間由早到晚排列）：`,
      '',
    ];

    dogLogs.forEach((l, idx) => {
      const peeStr = (l.pee_records || []).map((p, i) => `第${i + 1}次(${p})`).join('、') || '無';
      const poopStr = (l.poop_records || []).map((p, i) => `第${i + 1}次(${p})`).join('、') || '無';
      lines.push(`[#${idx + 1}] ${l.log_date} ${l.period_label}（${l.period_time || '-'}）`);
      lines.push(`    服務類型：${l.service_type === 'daycare' ? '安親' : '住宿'} | 記錄照護員：${l.staff_name}`);
      lines.push(`    活動狀態：${(l.activity_tags || []).join('、') || '-'}`);
      lines.push(`    吃飯狀況：${l.eat_status || '未填寫'}${l.eat_grams > 0 ? `（${l.eat_grams} g）` : '（依分裝回報）'}`);
      lines.push(`    喝水狀況：${l.drink_status || '未填寫'}${l.drink_ml > 0 ? `（${l.drink_ml} ml）` : '（依狀態回報）'}`);
      if (l.snack_status) lines.push(`    零食狀況：${l.snack_status}`);
      if (l.rest_status) lines.push(`    休息狀況：${l.rest_status}`);
      lines.push(`    尿尿紀錄：${peeStr}`);
      lines.push(`    大便紀錄：${poopStr}`);
      lines.push(`    特殊照護：${(l.special_care || []).join('、') || '無'}`);
      if (l.daycare_assessment?.length > 0 || l.suggested_next_hours) {
        lines.push(`    安親評估：${(l.daycare_assessment || []).join('、') || '無'} | 下次建議：${l.suggested_next_hours ? formatSuggestedNext(l.suggested_next_hours) : '未填寫'}`);
      }
      if (l.walk_assessment?.length > 0) {
        lines.push(`    散步評估：${l.walk_assessment.join('、')}`);
      }
      lines.push(`    照護員備註：${l.note || '無'}`);
      lines.push(`    附件照片數量：${(l.media_files || []).length} 筆`);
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
    const serviceLabel = currentDog.service_type === 'daycare' ? '安親' : '住宿';
    const msg = `🐾【狗宿喜 Dogs Comfort Zone】${currentDog.name}今日${serviceLabel}日記更新囉！\n\n📊 今日照護摘要：\n🍚 進食累計：${eatSummary}\n💧 喝水累計：${drinkSummary}\n💦 尿尿 ${todayStats.totalPee} 次 / 💩 大便 ${todayStats.totalPoop} 次\n\n👉 點擊專屬連結查看照片與時間軸：\n${shareUrl}\n🔑 驗證密碼：您的手機末四碼`;
    navigator.clipboard.writeText(msg);
    showToast('已複製飼主專屬連結與 LINE 報平安訊息！');
  };

  if (viewMode === 'owner_public') {
    if (loadingData) {
      return <div className="min-h-screen flex items-center justify-center text-[#7C5E44] font-bold">載入毛孩照護日記中...</div>;
    }
    if (!currentDog) {
      return <div className="min-h-screen flex items-center justify-center text-[#7C5E44] font-bold">找不到此毛孩的照護日記連結</div>;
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
              <h2 className="text-lg font-extrabold text-[#4A3828]">{currentDog.name} 的專屬照護日記</h2>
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
                解鎖查看照護日記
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
            defaultDateMode="today"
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
              <span className="text-xs font-extrabold text-[#8C6D53]">目前在館毛孩名單（{activeDogs.length} 位）</span>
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
                const isDaycare = dog.service_type === 'daycare';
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
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-extrabold">{dog.name}</span>
                      <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold ${
                        active
                          ? 'bg-white/20 text-white'
                          : isDaycare
                          ? 'bg-[#EDF3EF] text-[#4E6E5A]'
                          : 'bg-[#EFE7DC] text-[#7C5E44]'
                      }`}>
                        {isDaycare ? '安親' : '住宿'}
                      </span>
                    </div>
                    <div className={`text-[10px] ${active ? 'text-[#F8EBC8]' : 'text-[#8C6D53]'}`}>
                      {dog.room} · {dog.breed}
                    </div>
                  </button>
                );
              })}
            </div>

            {currentDog && (
              <div className="p-3 rounded-2xl bg-[#FAF7F2] border border-[#EAE0D2] space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-extrabold text-[#4A3828]">{currentDog.name}</span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                        currentDog.service_type === 'daycare'
                          ? 'bg-[#EDF3EF] text-[#4E6E5A]'
                          : 'bg-[#EFE7DC] text-[#7C5E44]'
                      }`}>
                        {currentDog.service_type === 'daycare' ? '安親中' : '住宿中'}
                      </span>
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-white text-[#7C5E44] font-bold border border-[#EAE0D2]">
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
                      編輯/切換
                    </button>
                    <button
                      type="button"
                      onClick={() => handleArchiveDog(currentDog)}
                      className="text-[11px] px-2.5 py-1 rounded-lg bg-[#F7ECEA] text-[#9E5B53] font-bold hover:bg-[#F0DCD9]"
                    >
                      {currentDog.service_type === 'daycare' ? '離館封存' : '辦理退房'}
                    </button>
                  </div>
                </div>

                {lastDaycareSummary && (
                  <div className="p-2.5 rounded-xl bg-[#EDF3EF]/80 border border-[#C3D6C9] text-xs space-y-1">
                    <div className="font-extrabold text-[#4E6E5A] flex items-center justify-between flex-wrap gap-1">
                      <span>📌 上次安親評估摘要{lastDaycareSummary.date ? `（${lastDaycareSummary.date}）` : ''}</span>
                      {lastDaycareSummary.hours ? (
                        <span className={`px-2 py-0.5 rounded-full text-white text-[10px] ${
                          Number(lastDaycareSummary.hours) === BOARDING_READY_VALUE ? 'bg-[#7C5E44]' : 'bg-[#6B8E78]'
                        }`}>
                          建議：{formatSuggestedNext(lastDaycareSummary.hours)}
                        </span>
                      ) : null}
                    </div>
                    {lastDaycareSummary.assessments.length > 0 && (
                      <div className="text-[#4E6E5A]">
                        安親狀態：{lastDaycareSummary.assessments.join('、')}
                      </div>
                    )}
                    {lastDaycareSummary.walks?.length > 0 && (
                      <div className="text-[#4E6E5A]">
                        散步狀態：{lastDaycareSummary.walks.join('、')}
                      </div>
                    )}
                    {lastDaycareSummary.note && (
                      <div className="text-[#5C4938] text-[11px]">備註：{lastDaycareSummary.note}</div>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {viewMode === 'staff' && currentDog && (
          <form onSubmit={handleSubmitLog} className="space-y-4">
            {/* 1. 照護時段標籤與個別化時間範圍 */}
            <section className="bg-white rounded-3xl p-4 border border-[#E8DFD3] shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold text-[#4A3828] flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#7C5E44]" /> 1. 選擇照護時段與時間範圍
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
                    {managingPeriods ? '完成編輯' : '管理標籤'}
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
                    + 自訂標籤
                  </button>
                </div>
              </div>

              {managingPeriods ? (
                <div className="p-3 rounded-2xl bg-[#F9F5EE] border border-[#E3D7C6] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#8C6D53]">可修改各時段標籤名稱（同步所有員工）：</span>
                    <button
                      type="button"
                      onClick={handleResetDefaultPeriods}
                      className="text-[11px] px-2.5 py-1 rounded-lg bg-white border border-[#D8C8B4] text-[#7C5E44] font-bold flex items-center gap-1 hover:bg-[#EFE7DC] shrink-0"
                    >
                      <RotateCcw className="w-3 h-3" /> 還原預設
                    </button>
                  </div>
                  {periods.map((p) => (
                    <div key={p.id} className="bg-white p-2.5 rounded-xl border border-[#EAE0D2] flex items-center justify-between gap-2">
                      {editingPeriodId === p.id ? (
                        <div className="flex-1 flex gap-1.5">
                          <input
                            type="text"
                            value={editingPeriodLabel}
                            onChange={(e) => setEditingPeriodLabel(e.target.value)}
                            placeholder="時段標籤名稱"
                            className="flex-1 text-xs px-2.5 py-1.5 rounded-lg border border-[#7C5E44]"
                          />
                          <button
                            type="button"
                            onClick={() => handleSavePeriodEdit(p.id)}
                            className="px-2.5 py-1 rounded-lg bg-[#6B8E78] text-white text-xs font-bold"
                          >
                            儲存
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingPeriodId(null)}
                            className="px-2.5 py-1 rounded-lg bg-gray-100 text-gray-600 text-xs"
                          >
                            取消
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="text-xs font-extrabold text-[#4A3828]">{p.label}</div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPeriodId(p.id);
                                setEditingPeriodLabel(p.label);
                              }}
                              className="p-1.5 text-[#7C5E44] hover:bg-[#F5EFE6] rounded-lg"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeletePeriod(p.id)}
                              className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              ) : !showCustomPeriodForm ? (
                <div className="flex flex-wrap gap-2">
                  {periods.map((p) => {
                    const active = selectedPeriodId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedPeriodId(p.id)}
                        className={`px-3.5 py-2 rounded-2xl border text-xs font-extrabold transition ${
                          active
                            ? 'bg-[#7C5E44] text-white border-[#7C5E44] shadow-sm'
                            : 'bg-[#FAF7F2] text-[#4A3828] border-[#E3D7C6] hover:bg-[#F2ECE1]'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="p-3.5 rounded-2xl bg-[#F7ECEA]/60 border border-[#E6C8C3] space-y-2.5">
                  <div className="text-xs font-extrabold text-[#9E5B53]">建立額外時段標籤</div>
                  <input
                    type="text"
                    value={customPeriodName}
                    onChange={(e) => setCustomPeriodName(e.target.value)}
                    placeholder="標籤名稱（如：下午加餐、傍晚安親）"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#D8C8B4] bg-white"
                  />
                  <label className="flex items-center gap-2 text-xs text-[#5C4938] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={saveCustomPeriod}
                      onChange={(e) => setSaveCustomPeriod(e.target.checked)}
                      className="rounded text-[#7C5E44]"
                    />
                    <span>將此標籤儲存為常用按鈕（同步給所有員工）</span>
                  </label>
                </div>
              )}

              {/* 個別化填寫時間範圍欄位 */}
              <div className="p-3 rounded-2xl bg-[#FAF7F2] border border-[#EAE0D2] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#7C5E44]" />
                  <span className="text-xs font-bold text-[#4A3828]">實際照護時間範圍：</span>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <input
                    type="time"
                    value={periodStartTime}
                    onChange={(e) => setPeriodStartTime(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl border border-[#D8C8B4] bg-white text-xs font-bold text-[#4A3828]"
                  />
                  <span className="text-xs font-bold text-[#8C6D53]">～</span>
                  <input
                    type="time"
                    value={periodEndTime}
                    onChange={(e) => setPeriodEndTime(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl border border-[#D8C8B4] bg-white text-xs font-bold text-[#4A3828]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const range = getCurrentTimeRange();
                      setPeriodStartTime(range.start);
                      setPeriodEndTime(range.end);
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-[#EFE7DC] text-[#7C5E44] text-[11px] font-bold hover:bg-[#E5D9C8]"
                  >
                    帶入現在
                  </button>
                </div>
              </div>
            </section>

            {/* 2. 活動狀態標籤 */}
            <section className="bg-white rounded-3xl p-4 border border-[#E8DFD3] shadow-sm">
              <EditableOptionManager
                title="2. 活動與精神狀態（可複選）"
                options={activityTags}
                selected={selectedActivities}
                accentClass="bg-[#7C5E44] text-white"
                onToggle={(item, renamed) => {
                  if (renamed) {
                    setSelectedActivities((prev) => prev.map((x) => (x === item ? renamed : x)));
                  } else {
                    setSelectedActivities((prev) =>
                      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
                    );
                  }
                }}
                onUpdateOptions={(updated) => {
                  setActivityTags(updated);
                  syncCustomOption('activity_tags', updated);
                }}
              />
            </section>

            {/* 3. 吃飯狀況與克數 (g) */}
            <section className="bg-white rounded-3xl p-4 border border-[#E8DFD3] shadow-sm space-y-3">
              <EditableOptionManager
                title="3. 吃飯狀況與克數 (g)（分裝免秤重可留白）"
                options={eatStatuses}
                selected={eatStatus}
                allowDeselectSingle
                accentClass="bg-[#A38266] text-white"
                onToggle={(val) => setEatStatus(val)}
                onUpdateOptions={(updated) => {
                  setEatStatuses(updated);
                  syncCustomOption('eat_statuses', updated);
                }}
              />
              <div className="p-3 rounded-2xl bg-[#FAF7F2] border border-[#EAE0D2] space-y-2">
                <div className="flex items-center gap-2">
                  <Utensils className="w-4 h-4 text-[#A38266]" />
                  <span className="text-xs font-bold text-[#4A3828]">實際進食克數：</span>
                  <input
                    type="number"
                    min="0"
                    value={eatGrams}
                    onChange={(e) => setEatGrams(e.target.value)}
                    placeholder="未填"
                    className="w-24 px-3 py-1.5 rounded-xl border border-[#D8C8B4] bg-white text-center text-sm font-extrabold text-[#4A3828]"
                  />
                  <span className="text-xs font-bold text-[#8C6D53]">g</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[30, 50, 100, 150].map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setEatGrams((prev) => String((Number(prev) || 0) + g))}
                      className="px-2.5 py-1 rounded-lg bg-white border border-[#E3D7C6] text-xs font-bold text-[#7C5E44] hover:bg-[#EFE7DC]"
                    >
                      +{g}g
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setEatGrams('')}
                    className="px-2.5 py-1 rounded-lg bg-[#EFE7DC] text-xs font-medium text-[#8C6D53]"
                  >
                    清除
                  </button>
                </div>
              </div>
            </section>

            {/* 4. 喝水狀況與毫升數 (ml) */}
            <section className="bg-white rounded-3xl p-4 border border-[#E8DFD3] shadow-sm space-y-3">
              <EditableOptionManager
                title="4. 喝水狀況與毫升數 (ml)（未量測可留白）"
                options={drinkStatuses}
                selected={drinkStatus}
                allowDeselectSingle
                accentClass="bg-[#6B8E78] text-white"
                onToggle={(val) => setDrinkStatus(val)}
                onUpdateOptions={(updated) => {
                  setDrinkStatuses(updated);
                  syncCustomOption('drink_statuses', updated);
                }}
              />
              <div className="p-3 rounded-2xl bg-[#EDF3EF]/70 border border-[#D3E2D8] space-y-2">
                <div className="flex items-center gap-2">
                  <Droplets className="w-4 h-4 text-[#6B8E78]" />
                  <span className="text-xs font-bold text-[#4A3828]">實際飲水毫升數：</span>
                  <input
                    type="number"
                    min="0"
                    value={drinkMl}
                    onChange={(e) => setDrinkMl(e.target.value)}
                    placeholder="未填"
                    className="w-24 px-3 py-1.5 rounded-xl border border-[#C3D6C9] bg-white text-center text-sm font-extrabold text-[#4A3828]"
                  />
                  <span className="text-xs font-bold text-[#6B8E78]">ml</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[50, 100, 150, 200].map((ml) => (
                    <button
                      key={ml}
                      type="button"
                      onClick={() => setDrinkMl((prev) => String((Number(prev) || 0) + ml))}
                      className="px-2.5 py-1 rounded-lg bg-white border border-[#C3D6C9] text-xs font-bold text-[#4E6E5A] hover:bg-[#E1ECE5]"
                    >
                      +{ml}ml
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setDrinkMl('')}
                    className="px-2.5 py-1 rounded-lg bg-[#DCE8E0] text-xs font-medium text-[#4E6E5A]"
                  >
                    清除
                  </button>
                </div>
              </div>
            </section>

            {/* 5. 逐次獨立選擇尿尿與大便型態 */}
            <section className="bg-white rounded-3xl p-4 border border-[#E8DFD3] shadow-sm space-y-4">
              <div className="text-sm font-extrabold text-[#4A3828]">5. 排泄紀錄（每次皆可獨立選擇型態）</div>

              <div className="p-3 rounded-2xl bg-[#EDF3EF]/60 border border-[#D3E2D8] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#4E6E5A]">💦 尿尿次數：{peeRecords.length} 次</span>
                  <button
                    type="button"
                    onClick={() => setPeeRecords((prev) => [...prev, '正常淡黃'])}
                    className="px-3 py-1 rounded-full bg-[#6B8E78] text-white text-xs font-bold hover:bg-[#587864]"
                  >
                    +1 次尿尿
                  </button>
                </div>
                {peeRecords.map((type, idx) => (
                  <div key={idx} className="bg-white p-2.5 rounded-xl border border-[#D3E2D8] space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold text-[#4E6E5A]">第 {idx + 1} 次尿尿型態：</span>
                      <button
                        type="button"
                        onClick={() => setPeeRecords((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-rose-500 text-[11px] font-bold"
                      >
                        移除
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {PEE_TYPES.map((pt) => (
                        <button
                          key={pt}
                          type="button"
                          onClick={() => setPeeRecords((prev) => prev.map((v, i) => (i === idx ? pt : v)))}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-medium border ${
                            type === pt
                              ? 'bg-[#6B8E78] text-white border-[#6B8E78]'
                              : 'bg-[#FAF7F2] text-[#5C4938] border-[#E3D7C6]'
                          }`}
                        >
                          {pt}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-3 rounded-2xl bg-[#FAF7F2] border border-[#E3D7C6] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#7C5E44]">💩 大便次數：{poopRecords.length} 次</span>
                  <button
                    type="button"
                    onClick={() => setPoopRecords((prev) => [...prev, '正常成型'])}
                    className="px-3 py-1 rounded-full bg-[#7C5E44] text-white text-xs font-bold hover:bg-[#654B35]"
                  >
                    +1 次大便
                  </button>
                </div>
                {poopRecords.map((type, idx) => (
                  <div key={idx} className="bg-white p-2.5 rounded-xl border border-[#E3D7C6] space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold text-[#7C5E44]">第 {idx + 1} 次大便型態：</span>
                      <button
                        type="button"
                        onClick={() => setPoopRecords((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-rose-500 text-[11px] font-bold"
                      >
                        移除
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {POOP_TYPES.map((pt) => (
                        <button
                          key={pt}
                          type="button"
                          onClick={() => setPoopRecords((prev) => prev.map((v, i) => (i === idx ? pt : v)))}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-medium border ${
                            type === pt
                              ? 'bg-[#7C5E44] text-white border-[#7C5E44]'
                              : 'bg-[#FAF7F2] text-[#5C4938] border-[#E3D7C6]'
                          }`}
                        >
                          {pt}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* 6. 零食、休息狀況與特殊照護 */}
            <section className="bg-white rounded-3xl p-4 border border-[#E8DFD3] shadow-sm space-y-4">
              <EditableOptionManager
                title="6. 零食狀況（單選）"
                options={snackStatusOptions}
                selected={snackStatus}
                allowDeselectSingle
                accentClass="bg-[#C98A82] text-white"
                onToggle={(val) => setSnackStatus(val)}
                onUpdateOptions={(updated) => {
                  setSnackStatusOptions(updated);
                  syncCustomOption('snack_statuses', updated);
                }}
              />
              <EditableOptionManager
                title="7. 休息狀況（單選）"
                options={restStatusOptions}
                selected={restStatus}
                allowDeselectSingle
                accentClass="bg-[#6B8E78] text-white"
                onToggle={(val) => setRestStatus(val)}
                onUpdateOptions={(updated) => {
                  setRestStatusOptions(updated);
                  syncCustomOption('rest_statuses', updated);
                }}
              />
              <EditableOptionManager
                title="8. 特殊照護項目（可複選）"
                options={specialCares}
                selected={selectedSpecials}
                accentClass="bg-[#C98A82] text-white"
                onToggle={(item, renamed) => {
                  if (renamed) {
                    setSelectedSpecials((prev) => prev.map((x) => (x === item ? renamed : x)));
                  } else {
                    setSelectedSpecials((prev) =>
                      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
                    );
                  }
                }}
                onUpdateOptions={(updated) => {
                  setSpecialCares(updated);
                  syncCustomOption('special_cares', updated);
                }}
              />
            </section>

            {/* 安親專屬：安親狀態評估、散步評估與下次建議安親時數／可住宿 */}
            {currentDog.service_type === 'daycare' && (
              <section className="bg-white rounded-3xl p-4 border border-[#C3D6C9] shadow-sm space-y-4">
                <EditableOptionManager
                  title="安親狀態評估（下次預約將自動帶出參考）"
                  options={daycareAssessmentOptions}
                  selected={daycareAssessments}
                  accentClass="bg-[#6B8E78] text-white"
                  onToggle={(item, renamed) => {
                    if (renamed) {
                      setDaycareAssessments((prev) => prev.map((x) => (x === item ? renamed : x)));
                    } else {
                      setDaycareAssessments((prev) =>
                        prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
                      );
                    }
                  }}
                  onUpdateOptions={(updated) => {
                    setDaycareAssessmentOptions(updated);
                    syncCustomOption('daycare_assessments', updated);
                  }}
                />
                <EditableOptionManager
                  title="散步評估（可複選）"
                  options={walkAssessmentOptions}
                  selected={walkAssessments}
                  accentClass="bg-[#7C5E44] text-white"
                  onToggle={(item, renamed) => {
                    if (renamed) {
                      setWalkAssessments((prev) => prev.map((x) => (x === item ? renamed : x)));
                    } else {
                      setWalkAssessments((prev) =>
                        prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
                      );
                    }
                  }}
                  onUpdateOptions={(updated) => {
                    setWalkAssessmentOptions(updated);
                    syncCustomOption('walk_assessments', updated);
                  }}
                />
                <div className="p-3 rounded-2xl bg-[#EDF3EF]/70 border border-[#D3E2D8] space-y-2">
                  <div className="text-xs font-extrabold text-[#4E6E5A]">下次建議安親時數</div>
                  <div className="flex flex-wrap items-center gap-2">
                    {DAYCARE_HOUR_PRESETS.map((hr) => (
                      <button
                        key={hr}
                        type="button"
                        onClick={() => setSuggestedNextHours(String(hr))}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                          Number(suggestedNextHours) === hr
                            ? 'bg-[#6B8E78] text-white border-[#6B8E78]'
                            : 'bg-white text-[#4E6E5A] border-[#C3D6C9]'
                        }`}
                      >
                        {hr} 小時
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setSuggestedNextHours(String(BOARDING_READY_VALUE))}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                        Number(suggestedNextHours) === BOARDING_READY_VALUE
                          ? 'bg-[#7C5E44] text-white border-[#7C5E44]'
                          : 'bg-white text-[#7C5E44] border-[#D8C8B4]'
                      }`}
                    >
                      可住宿
                    </button>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={Number(suggestedNextHours) === BOARDING_READY_VALUE ? '' : suggestedNextHours}
                        onChange={(e) => setSuggestedNextHours(e.target.value)}
                        placeholder="自訂"
                        className="w-16 px-2 py-1.5 rounded-xl border border-[#C3D6C9] bg-white text-center text-xs font-bold text-[#4A3828]"
                      />
                      <span className="text-xs text-[#4E6E5A] font-bold">小時</span>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* 9. 照片多檔上傳（限制僅照片、每時刻最多 5 張） */}
            <section className="bg-white rounded-3xl p-4 border border-[#E8DFD3] shadow-sm space-y-3">
              <div className="text-sm font-extrabold text-[#4A3828]">9. 上傳照片與照護小語</div>
              <label className="flex flex-col items-center justify-center p-4 rounded-2xl border-2 border-dashed border-[#D8C8B4] bg-[#FAF7F2] hover:bg-[#F2ECE1] cursor-pointer transition text-center space-y-1">
                <div className="flex items-center gap-2 text-[#7C5E44] font-bold text-xs">
                  <Camera className="w-4 h-4" />
                  <span>
                    {pendingFiles.length >= MAX_PHOTOS_PER_LOG
                      ? `已達上限（${MAX_PHOTOS_PER_LOG}/${MAX_PHOTOS_PER_LOG} 張）`
                      : `點擊選擇照片（${pendingFiles.length}/${MAX_PHOTOS_PER_LOG} 張，支援相機與相簿多選）`}
                  </span>
                </div>
                <span className="text-[10px] text-[#8C6D53]">照片將自動壓縮（每時刻最多 {MAX_PHOTOS_PER_LOG} 張）；短片請改傳官方 LINE</span>
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  disabled={pendingFiles.length >= MAX_PHOTOS_PER_LOG}
                  onChange={handleFileSelect}
                  className="hidden"
                />
              </label>

              {pendingFiles.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {pendingFiles.map((f, idx) => (
                    <div key={idx} className="relative aspect-square rounded-xl overflow-hidden bg-black/5 border border-[#E3D7C6]">
                      <img src={f.previewUrl} alt="" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => removePendingFile(idx)}
                        className="absolute top-1 right-1 bg-black/60 text-white rounded-full p-1"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <textarea
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="寫下給飼主的溫暖觀察小語（例如：今天散步遇到小柯基，搖尾巴打招呼超有禮貌喔！）"
                className="w-full p-3 rounded-2xl border border-[#D8C8B4] bg-[#FAF7F2] text-xs focus:outline-none focus:border-[#7C5E44]"
              />

              <div className="pt-1 flex items-center justify-between text-[11px] text-[#8C6D53]">
                <span>自動綁定記錄者：<strong>{staffUser?.name}</strong></span>
                <span>送出後即時同步至飼主日記</span>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3.5 rounded-2xl bg-[#7C5E44] text-white font-extrabold text-sm shadow-md hover:bg-[#654B35] transition disabled:opacity-50"
              >
                {submitting ? '正在壓縮照片並同步至雲端...' : `送出「${currentDog.name}」的照護紀錄`}
              </button>
            </section>

            {/* 員工端已送出紀錄管理 */}
            {currentDogLogs.length > 0 && (
              <section className="space-y-3 pt-2">
                <div className="text-xs font-extrabold text-[#8C6D53] px-1">
                  本次紀錄管理（僅含此次在館資料，預設顯示今天）
                </div>
                <OwnerTimelineView
                  dog={currentDog}
                  logs={currentDogLogs}
                  sortOrder="desc"
                  enableDateFilter
                  defaultDateMode="today"
                  hideHeaderSummary
                  allowEditDelete
                  onEditLog={openEditLogModal}
                  onDeleteLog={handleDeleteLog}
                  onOpenLightbox={(items, index) => setLightbox({ open: true, items, index })}
                />
              </section>
            )}
          </form>
        )}

        {/* 飼主日記預覽 */}
        {viewMode === 'owner_preview' && currentDog && (
          <div className="space-y-4">
            <div className="bg-white rounded-3xl p-4 border border-[#E8DFD3] shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-extrabold text-[#4A3828]">分享給「{currentDog.owner_name}」的專屬連結</div>
                <div className="text-[11px] text-[#8C6D53]">此連結僅顯示本次入住/安親資料，不會重複載入舊照片，最省流量</div>
              </div>
              <button
                type="button"
                onClick={handleCopyLineShare}
                className="shrink-0 px-4 py-2.5 rounded-2xl bg-[#6B8E78] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 hover:bg-[#587864]"
              >
                <Copy className="w-3.5 h-3.5" /> 複製 LINE 分享訊息
              </button>
            </div>

            <OwnerTimelineView
              dog={currentDog}
              logs={currentDogLogs}
              sortOrder="asc"
              enableDateFilter
              defaultDateMode="today"
              onOpenLightbox={(items, index) => setLightbox({ open: true, items, index })}
            />
          </div>
        )}

        {/* 歷史封存庫（只供存證調閱與匯出，回訪請改由「新增毛孩 → 選擇既有毛孩」建立新紀錄） */}
        {viewMode === 'archive' && (
          <section className="space-y-3">
            <div className="bg-white rounded-3xl p-4 border border-[#E8DFD3] shadow-sm">
              <h2 className="text-sm font-extrabold text-[#4A3828] flex items-center gap-1.5">
                <Archive className="w-4 h-4 text-[#7C5E44]" /> 已離館歷史封存存證庫
              </h2>
              <p className="text-xs text-[#8C6D53] mt-1">
                所有過去安親/住宿的紀錄皆完整留底供查閱匯出；若狗狗再次來訪，請回首頁點「新增毛孩 → 選擇既有毛孩」即可帶入基本資料並獨立建檔。
              </p>
            </div>

            {archivedDogs.length === 0 ? (
              <div className="bg-white rounded-3xl p-8 border border-[#E8DFD3] text-center text-xs text-[#8C6D53]">
                目前尚無已離館封存的紀錄
              </div>
            ) : (
              archivedDogs.map((dog) => {
                const count = logs.filter((l) => l.dog_id === dog.id).length;
                return (
                  <div key={dog.id} className="bg-white rounded-3xl p-4 border border-[#E8DFD3] shadow-sm flex items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-extrabold text-[#4A3828]">
                        {dog.name} <span className="text-xs font-normal text-[#8C6D53]">（{dog.breed} · {dog.room}）</span>
                      </div>
                      <div className="text-[11px] text-[#8C6D53] mt-0.5">
                        {dog.service_type === 'daycare' ? '安親' : '住宿'} ｜ {dog.check_in_date} ～ {dog.check_out_date || '-'} ｜ 共 {count} 筆紀錄
                      </div>
                      {(dog.last_daycare_assessment?.length > 0 || dog.last_suggested_hours) && (
                        <div className="text-[11px] text-[#4E6E5A] font-bold mt-1">
                          安親評估：{dog.last_daycare_assessment?.join('、') || '已記錄'}
                          {dog.last_suggested_hours ? `（建議：${formatSuggestedNext(dog.last_suggested_hours)}）` : ''}
                        </div>
                      )}
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setArchiveDetailDog(dog)}
                        className="px-2.5 py-1.5 rounded-xl bg-[#FAF7F2] border border-[#D8C8B4] text-xs font-bold text-[#7C5E44]"
                      >
                        檢視
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExportReport(dog)}
                        className="px-2.5 py-1.5 rounded-xl bg-[#7C5E44] text-white text-xs font-bold flex items-center gap-1"
                      >
                        <Download className="w-3.5 h-3.5" /> 匯出
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </section>
        )}
      </main>

      {/* 修改已送出照護紀錄彈窗 */}
      {editingLog && editForm && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveEditLog} className="bg-white w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-3xl p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between sticky top-0 bg-white pb-2 border-b border-[#EAE0D2] z-10">
              <h3 className="text-base font-extrabold text-[#4A3828]">修改照護紀錄與照片</h3>
              <button type="button" onClick={() => { setEditingLog(null); setEditForm(null); setEditPendingFiles([]); }} className="p-1 text-[#8C6D53]">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-bold text-[#5C4938] mb-1">日期</label>
                <input
                  type="date"
                  value={editForm.log_date}
                  onChange={(e) => setEditForm({ ...editForm, log_date: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-xl border border-[#D8C8B4] text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#5C4938] mb-1">時段標籤</label>
                <input
                  type="text"
                  value={editForm.period_label}
                  onChange={(e) => setEditForm({ ...editForm, period_label: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-xl border border-[#D8C8B4] text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#5C4938] mb-1">時間範圍（起～訖）</label>
                <div className="flex items-center gap-1">
                  <input
                    type="time"
                    value={editForm.period_start_time}
                    onChange={(e) => setEditForm({ ...editForm, period_start_time: e.target.value })}
                    className="w-full px-1.5 py-2 rounded-xl border border-[#D8C8B4] text-xs"
                  />
                  <span className="text-xs text-[#8C6D53]">~</span>
                  <input
                    type="time"
                    value={editForm.period_end_time}
                    onChange={(e) => setEditForm({ ...editForm, period_end_time: e.target.value })}
                    className="w-full px-1.5 py-2 rounded-xl border border-[#D8C8B4] text-xs"
                  />
                </div>
              </div>
            </div>

            <EditableOptionManager
              title="活動與精神狀態"
              options={activityTags}
              selected={editForm.activity_tags}
              accentClass="bg-[#7C5E44] text-white"
              onToggle={(item, renamed) => {
                if (renamed) {
                  setEditForm((prev) => ({
                    ...prev,
                    activity_tags: prev.activity_tags.map((x) => (x === item ? renamed : x)),
                  }));
                } else {
                  setEditForm((prev) => ({
                    ...prev,
                    activity_tags: prev.activity_tags.includes(item)
                      ? prev.activity_tags.filter((x) => x !== item)
                      : [...prev.activity_tags, item],
                  }));
                }
              }}
              onUpdateOptions={(updated) => {
                setActivityTags(updated);
                syncCustomOption('activity_tags', updated);
              }}
            />

            <div className="space-y-2">
              <EditableOptionManager
                title="吃飯狀況"
                options={eatStatuses}
                selected={editForm.eat_status}
                allowDeselectSingle
                accentClass="bg-[#A38266] text-white"
                onToggle={(val) => setEditForm((prev) => ({ ...prev, eat_status: val }))}
                onUpdateOptions={(updated) => {
                  setEatStatuses(updated);
                  syncCustomOption('eat_statuses', updated);
                }}
              />
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#5C4938]">吃飯克數：</span>
                <input
                  type="number"
                  min="0"
                  value={editForm.eat_grams}
                  onChange={(e) => setEditForm({ ...editForm, eat_grams: e.target.value })}
                  placeholder="未填"
                  className="w-24 px-2.5 py-1.5 rounded-xl border border-[#D8C8B4] text-xs font-bold"
                />
                <span className="text-xs text-[#8C6D53]">g</span>
              </div>
            </div>

            <div className="space-y-2">
              <EditableOptionManager
                title="喝水狀況"
                options={drinkStatuses}
                selected={editForm.drink_status}
                allowDeselectSingle
                accentClass="bg-[#6B8E78] text-white"
                onToggle={(val) => setEditForm((prev) => ({ ...prev, drink_status: val }))}
                onUpdateOptions={(updated) => {
                  setDrinkStatuses(updated);
                  syncCustomOption('drink_statuses', updated);
                }}
              />
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#5C4938]">喝水毫升數：</span>
                <input
                  type="number"
                  min="0"
                  value={editForm.drink_ml}
                  onChange={(e) => setEditForm({ ...editForm, drink_ml: e.target.value })}
                  placeholder="未填"
                  className="w-24 px-2.5 py-1.5 rounded-xl border border-[#D8C8B4] text-xs font-bold"
                />
                <span className="text-xs text-[#8C6D53]">ml</span>
              </div>
            </div>

            <EditableOptionManager
              title="零食狀況"
              options={snackStatusOptions}
              selected={editForm.snack_status}
              allowDeselectSingle
              accentClass="bg-[#C98A82] text-white"
              onToggle={(val) => setEditForm((prev) => ({ ...prev, snack_status: val }))}
              onUpdateOptions={(updated) => {
                setSnackStatusOptions(updated);
                syncCustomOption('snack_statuses', updated);
              }}
            />

            <EditableOptionManager
              title="休息狀況"
              options={restStatusOptions}
              selected={editForm.rest_status}
              allowDeselectSingle
              accentClass="bg-[#6B8E78] text-white"
              onToggle={(val) => setEditForm((prev) => ({ ...prev, rest_status: val }))}
              onUpdateOptions={(updated) => {
                setRestStatusOptions(updated);
                syncCustomOption('rest_statuses', updated);
              }}
            />

            {/* 排泄紀錄完整增刪改 */}
            <div className="space-y-3">
              <div className="text-xs font-extrabold text-[#4A3828]">排泄紀錄（可新增、刪除或修改每次型態）</div>

              <div className="p-3 rounded-2xl bg-[#EDF3EF]/60 border border-[#D3E2D8] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#4E6E5A]">💦 尿尿次數：{editForm.pee_records.length} 次</span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditForm((prev) => ({
                        ...prev,
                        pee_records: [...prev.pee_records, '正常淡黃'],
                      }))
                    }
                    className="px-3 py-1 rounded-full bg-[#6B8E78] text-white text-xs font-bold hover:bg-[#587864]"
                  >
                    +1 次尿尿
                  </button>
                </div>
                {editForm.pee_records.map((type, idx) => (
                  <div key={idx} className="bg-white p-2.5 rounded-xl border border-[#D3E2D8] space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold text-[#4E6E5A]">第 {idx + 1} 次尿尿型態：</span>
                      <button
                        type="button"
                        onClick={() =>
                          setEditForm((prev) => ({
                            ...prev,
                            pee_records: prev.pee_records.filter((_, i) => i !== idx),
                          }))
                        }
                        className="text-rose-500 text-[11px] font-bold"
                      >
                        移除
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {PEE_TYPES.map((pt) => (
                        <button
                          key={pt}
                          type="button"
                          onClick={() =>
                            setEditForm((prev) => ({
                              ...prev,
                              pee_records: prev.pee_records.map((v, i) => (i === idx ? pt : v)),
                            }))
                          }
                          className={`px-2.5 py-1 rounded-full text-[11px] font-medium border ${
                            type === pt
                              ? 'bg-[#6B8E78] text-white border-[#6B8E78]'
                              : 'bg-[#FAF7F2] text-[#5C4938] border-[#E3D7C6]'
                          }`}
                        >
                          {pt}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-3 rounded-2xl bg-[#FAF7F2] border border-[#E3D7C6] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#7C5E44]">💩 大便次數：{editForm.poop_records.length} 次</span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditForm((prev) => ({
                        ...prev,
                        poop_records: [...prev.poop_records, '正常成型'],
                      }))
                    }
                    className="px-3 py-1 rounded-full bg-[#7C5E44] text-white text-xs font-bold hover:bg-[#654B35]"
                  >
                    +1 次大便
                  </button>
                </div>
                {editForm.poop_records.map((type, idx) => (
                  <div key={idx} className="bg-white p-2.5 rounded-xl border border-[#E3D7C6] space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold text-[#7C5E44]">第 {idx + 1} 次大便型態：</span>
                      <button
                        type="button"
                        onClick={() =>
                          setEditForm((prev) => ({
                            ...prev,
                            poop_records: prev.poop_records.filter((_, i) => i !== idx),
                          }))
                        }
                        className="text-rose-500 text-[11px] font-bold"
                      >
                        移除
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {POOP_TYPES.map((pt) => (
                        <button
                          key={pt}
                          type="button"
                          onClick={() =>
                            setEditForm((prev) => ({
                              ...prev,
                              poop_records: prev.poop_records.map((v, i) => (i === idx ? pt : v)),
                            }))
                          }
                          className={`px-2.5 py-1 rounded-full text-[11px] font-medium border ${
                            type === pt
                              ? 'bg-[#7C5E44] text-white border-[#7C5E44]'
                              : 'bg-[#FAF7F2] text-[#5C4938] border-[#E3D7C6]'
                          }`}
                        >
                          {pt}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <EditableOptionManager
              title="特殊照護項目"
              options={specialCares}
              selected={editForm.special_care}
              accentClass="bg-[#C98A82] text-white"
              onToggle={(item, renamed) => {
                if (renamed) {
                  setEditForm((prev) => ({
                    ...prev,
                    special_care: prev.special_care.map((x) => (x === item ? renamed : x)),
                  }));
                } else {
                  setEditForm((prev) => ({
                    ...prev,
                    special_care: prev.special_care.includes(item)
                      ? prev.special_care.filter((x) => x !== item)
                      : [...prev.special_care, item],
                  }));
                }
              }}
              onUpdateOptions={(updated) => {
                setSpecialCares(updated);
                syncCustomOption('special_cares', updated);
              }}
            />

            <EditableOptionManager
              title="散步評估"
              options={walkAssessmentOptions}
              selected={editForm.walk_assessment}
              accentClass="bg-[#7C5E44] text-white"
              onToggle={(item, renamed) => {
                if (renamed) {
                  setEditForm((prev) => ({
                    ...prev,
                    walk_assessment: prev.walk_assessment.map((x) => (x === item ? renamed : x)),
                  }));
                } else {
                  setEditForm((prev) => ({
                    ...prev,
                    walk_assessment: prev.walk_assessment.includes(item)
                      ? prev.walk_assessment.filter((x) => x !== item)
                      : [...prev.walk_assessment, item],
                  }));
                }
              }}
              onUpdateOptions={(updated) => {
                setWalkAssessmentOptions(updated);
                syncCustomOption('walk_assessments', updated);
              }}
            />

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#5C4938]">
                  照片管理（現有 {(editForm.media_files?.length || 0) + editPendingFiles.length}/{MAX_PHOTOS_PER_LOG} 張）
                </span>
                <label className={`text-xs px-3 py-1 rounded-full bg-[#EFE7DC] text-[#7C5E44] font-bold flex items-center gap-1 ${
                  (editForm.media_files?.length || 0) + editPendingFiles.length >= MAX_PHOTOS_PER_LOG
                    ? 'opacity-50 pointer-events-none'
                    : 'cursor-pointer hover:bg-[#E5D9C8]'
                }`}>
                  <Camera className="w-3.5 h-3.5" /> + 補傳照片
                  <input
                    type="file"
                    multiple
                    accept="image/*"
                    disabled={(editForm.media_files?.length || 0) + editPendingFiles.length >= MAX_PHOTOS_PER_LOG}
                    onChange={handleEditFileSelect}
                    className="hidden"
                  />
                </label>
              </div>

              {(editForm.media_files?.length > 0 || editPendingFiles.length > 0) ? (
                <div className="grid grid-cols-3 gap-2">
                  {(editForm.media_files || []).map((m, idx) => (
                    <div key={`old-${idx}`} className="relative aspect-square rounded-xl overflow-hidden bg-black/5 border border-[#E3D7C6]">
                      {m.type === 'video' ? (
                        <video src={m.url} className="w-full h-full object-cover" />
                      ) : (
                        <img src={m.url} alt="" className="w-full h-full object-cover" />
                      )}
                      <button
                        type="button"
                        onClick={() => removeExistingEditMedia(idx)}
                        title="刪除此張"
                        className="absolute top-1 right-1 bg-rose-600/90 text-white rounded-full p-1 shadow"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                  {editPendingFiles.map((f, idx) => (
                    <div key={`new-${idx}`} className="relative aspect-square rounded-xl overflow-hidden bg-black/5 border-2 border-[#6B8E78]">
                      <img src={f.previewUrl} alt="" className="w-full h-full object-cover" />
                      <span className="absolute bottom-1 left-1 bg-[#6B8E78] text-white text-[9px] px-1.5 py-0.2 rounded">待上傳</span>
                      <button
                        type="button"
                        onClick={() => removeNewEditMedia(idx)}
                        className="absolute top-1 right-1 bg-black/60 text-white rounded-full p-1"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-[#FAF7F2] border border-dashed border-[#D8C8B4] text-center text-[11px] text-[#8C6D53]">
                  此筆紀錄目前無照片，可點擊右上角「+ 補傳照片」新增（每時刻最多 {MAX_PHOTOS_PER_LOG} 張；短片請改傳官方 LINE）
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-[#5C4938] mb-1">照護小語</label>
              <textarea
                rows={3}
                value={editForm.note}
                onChange={(e) => setEditForm({ ...editForm, note: e.target.value })}
                className="w-full p-3 rounded-xl border border-[#D8C8B4] bg-[#FAF7F2] text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={savingEdit}
              className="w-full py-3 rounded-2xl bg-[#7C5E44] text-white text-xs font-extrabold hover:bg-[#654B35] disabled:opacity-50"
            >
              {savingEdit ? '壓縮上傳並儲存修改中...' : '確認儲存修改'}
            </button>
          </form>
        </div>
      )}

      {/* 新增/編輯毛孩彈窗（支援選擇既有毛孩或建立新毛孩） */}
      {dogModalOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveDog} className="bg-white w-full max-w-md rounded-3xl p-5 space-y-3.5 shadow-xl max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#4A3828]">{editingDog ? '編輯毛孩資料' : '新增毛孩'}</h3>
              <button type="button" onClick={() => setDogModalOpen(false)} className="p-1 text-[#8C6D53]">
                <X className="w-5 h-5" />
              </button>
            </div>

            {!editingDog && (
              <div className="grid grid-cols-2 gap-1.5 bg-[#F2ECE1] p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setDogModalTab('new')}
                  className={`py-1.5 rounded-lg text-xs font-extrabold transition ${
                    dogModalTab === 'new' ? 'bg-white text-[#4A3828] shadow-sm' : 'text-[#8C6D53]'
                  }`}
                >
                  建立新毛孩
                </button>
                <button
                  type="button"
                  onClick={() => setDogModalTab('existing')}
                  className={`py-1.5 rounded-lg text-xs font-extrabold transition ${
                    dogModalTab === 'existing' ? 'bg-white text-[#4A3828] shadow-sm' : 'text-[#8C6D53]'
                  }`}
                >
                  選擇既有毛孩（{uniquePreviousDogs.length}）
                </button>
              </div>
            )}

            {!editingDog && dogModalTab === 'existing' ? (
              <div className="space-y-2.5">
                <input
                  type="text"
                  value={existingSearch}
                  onChange={(e) => setExistingSearch(e.target.value)}
                  placeholder="搜尋毛孩名字、飼主姓名或末四碼..."
                  className="w-full px-3 py-2 rounded-xl border border-[#D8C8B4] bg-[#FAF7F2] text-xs"
                />
                <div className="max-h-64 overflow-y-auto space-y-2">
                  {filteredPreviousDogs.length === 0 ? (
                    <div className="p-4 text-center text-xs text-[#8C6D53]">找不到符合的毛孩資料</div>
                  ) : (
                    filteredPreviousDogs.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => handleSelectExistingDog(d)}
                        className="w-full text-left p-3 rounded-2xl border border-[#E3D7C6] bg-[#FAF7F2] hover:bg-[#EFE7DC] transition space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold text-[#4A3828]">
                            {d.name} <span className="font-normal text-[#8C6D53]">（{d.breed || '未填品種'}）</span>
                          </span>
                          <span className="text-[10px] text-[#7C5E44] font-bold">帶入資料 →</span>
                        </div>
                        <div className="text-[11px] text-[#8C6D53]">
                          飼主：{d.owner_name}（末四碼 {d.owner_phone_last4}）
                        </div>
                        {(d.last_daycare_assessment?.length > 0 || d.last_suggested_hours) && (
                          <div className="text-[10px] text-[#4E6E5A] font-bold">
                            上次安親：{d.last_daycare_assessment?.join('、') || '已評估'}
                            {d.last_suggested_hours ? `（建議：${formatSuggestedNext(d.last_suggested_hours)}）` : ''}
                          </div>
                        )}
                      </button>
                    ))
                  )}
                </div>
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-bold text-[#5C4938] mb-1">本次服務類型 *</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setDogForm({ ...dogForm, service_type: 'daycare' })}
                      className={`py-2 rounded-xl text-xs font-extrabold border transition ${
                        dogForm.service_type === 'daycare'
                          ? 'bg-[#6B8E78] text-white border-[#6B8E78]'
                          : 'bg-[#FAF7F2] text-[#5C4938] border-[#E3D7C6]'
                      }`}
                    >
                      安親
                    </button>
                    <button
                      type="button"
                      onClick={() => setDogForm({ ...dogForm, service_type: 'boarding' })}
                      className={`py-2 rounded-xl text-xs font-extrabold border transition ${
                        dogForm.service_type !== 'daycare'
                          ? 'bg-[#7C5E44] text-white border-[#7C5E44]'
                          : 'bg-[#FAF7F2] text-[#5C4938] border-[#E3D7C6]'
                      }`}
                    >
                      住宿
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-[#5C4938] mb-1">毛孩名字 *</label>
                    <input
                      type="text"
                      required
                      value={dogForm.name}
                      onChange={(e) => setDogForm({ ...dogForm, name: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-[#D8C8B4] text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#5C4938] mb-1">品種</label>
                    <input
                      type="text"
                      value={dogForm.breed}
                      onChange={(e) => setDogForm({ ...dogForm, breed: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-[#D8C8B4] text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#5C4938] mb-1">房號/區域</label>
                    <input
                      type="text"
                      value={dogForm.room}
                      onChange={(e) => setDogForm({ ...dogForm, room: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-[#D8C8B4] text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#5C4938] mb-1">飼主姓名 *</label>
                    <input
                      type="text"
                      required
                      value={dogForm.owner_name}
                      onChange={(e) => setDogForm({ ...dogForm, owner_name: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-[#D8C8B4] text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#5C4938] mb-1">飼主手機末四碼（專屬連結驗證密碼）*</label>
                  <input
                    type="tel"
                    maxLength={4}
                    required
                    value={dogForm.owner_phone_last4}
                    onChange={(e) => setDogForm({ ...dogForm, owner_phone_last4: e.target.value })}
                    placeholder="例如：8821"
                    className="w-full px-3 py-2 rounded-xl border border-[#D8C8B4] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#5C4938] mb-1">特殊照護叮嚀</label>
                  <textarea
                    rows={2}
                    value={dogForm.care_notes}
                    onChange={(e) => setDogForm({ ...dogForm, care_notes: e.target.value })}
                    placeholder="例如：對特定聲音敏感、需拌藥、低壓散步節奏..."
                    className="w-full px-3 py-2 rounded-xl border border-[#D8C8B4] text-xs"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-3 rounded-2xl bg-[#7C5E44] text-white text-xs font-extrabold hover:bg-[#654B35]"
                >
                  {editingDog ? '儲存修改' : '建立本次獨立資料'}
                </button>
              </>
            )}
          </form>
        </div>
      )}

      {/* 歷史封存詳情彈窗 */}
      {archiveDetailDog && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-[#FAF7F2] w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-3xl p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between sticky top-0 bg-[#FAF7F2] pb-2 border-b border-[#E8DFD3] z-10">
              <div>
                <h3 className="text-base font-extrabold text-[#4A3828]">{archiveDetailDog.name} 的歷史封存存證</h3>
                <p className="text-[11px] text-[#8C6D53]">入住 {archiveDetailDog.check_in_date} ～ 離館 {archiveDetailDog.check_out_date}</p>
              </div>
              <button type="button" onClick={() => setArchiveDetailDog(null)} className="p-1 text-[#8C6D53]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <OwnerTimelineView
              dog={archiveDetailDog}
              logs={logs.filter((l) => l.dog_id === archiveDetailDog.id)}
              sortOrder="asc"
              enableDateFilter
              defaultDateMode="today"
              showStaffAudit
              onOpenLightbox={(items, index) => setLightbox({ open: true, items, index })}
            />
          </div>
        </div>
      )}

      <LightboxModal lightbox={lightbox} onClose={() => setLightbox({ ...lightbox, open: false })} setLightbox={setLightbox} />
    </div>
  );
}

// 飼主時間軸元件（含「有無喝水、有無吃零食、有無吃飯、休息狀況、散步狀況」總覽摘要）
function OwnerTimelineView({
  dog,
  logs,
  sortOrder = 'asc',
  enableDateFilter = true,
  defaultDateMode = 'today',
  showStaffAudit = false,
  hideHeaderSummary = false,
  allowEditDelete = false,
  onEditLog,
  onDeleteLog,
  onOpenLightbox,
}) {
  const availableDates = useMemo(() => {
    const set = new Set();
    logs.forEach((l) => {
      const d = l.log_date || l.created_at?.slice(0, 10);
      if (d) set.add(d);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [logs]);

  const initialDate = useMemo(() => {
    if (defaultDateMode === 'all') return 'ALL';
    const today = getLocalTodayStr();
    if (availableDates.includes(today)) return today;
    return availableDates[0] || today;
  }, [defaultDateMode, availableDates]);

  const [selectedDate, setSelectedDate] = useState(initialDate);

  useEffect(() => {
    setSelectedDate(initialDate);
  }, [dog?.id, initialDate]);

  const displayedLogs = useMemo(() => {
    const filtered = selectedDate === 'ALL'
      ? logs
      : logs.filter((l) => (l.log_date || l.created_at?.slice(0, 10)) === selectedDate);

    return [...filtered].sort((a, b) => {
      const dateA = a.log_date || a.created_at?.slice(0, 10) || '';
      const dateB = b.log_date || b.created_at?.slice(0, 10) || '';
      if (sortOrder === 'asc') {
        const dateDiff = dateA.localeCompare(dateB);
        if (dateDiff !== 0) return dateDiff;
        const timeDiff = parsePeriodStartMinutes(a.period_time) - parsePeriodStartMinutes(b.period_time);
        if (timeDiff !== 0) return timeDiff;
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      } else {
        const dateDiff = dateB.localeCompare(dateA);
        if (dateDiff !== 0) return dateDiff;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
    });
  }, [logs, selectedDate, sortOrder]);

  const summaryTargetDate = useMemo(() => {
    if (selectedDate !== 'ALL') return selectedDate;
    const today = getLocalTodayStr();
    if (availableDates.includes(today)) return today;
    return availableDates[0] || today;
  }, [selectedDate, availableDates]);

  const summaryStats = useMemo(() => {
    const targetLogs = logs.filter((l) => (l.log_date || l.created_at?.slice(0, 10)) === summaryTargetDate);
    const hasGramsInput = targetLogs.some(
      (l) => l.eat_grams !== '' && l.eat_grams !== null && l.eat_grams !== undefined && Number(l.eat_grams) > 0
    );
    const hasMlInput = targetLogs.some(
      (l) => l.drink_ml !== '' && l.drink_ml !== null && l.drink_ml !== undefined && Number(l.drink_ml) > 0
    );
    const hasWater =
      targetLogs.some((l) => l.drink_status && l.drink_status !== '未喝水') || hasMlInput;
    const hasMeal =
      targetLogs.some((l) => l.eat_status && l.eat_status !== '沒吃') || hasGramsInput;
    const hasSnack = targetLogs.some((l) => l.snack_status && l.snack_status !== '未吃零食');
    const restList = Array.from(new Set(targetLogs.map((l) => l.rest_status).filter(Boolean)));
    const walkList = Array.from(
      new Set(targetLogs.flatMap((l) => (Array.isArray(l.walk_assessment) ? l.walk_assessment : [])))
    );

    return {
      totalGrams: targetLogs.reduce((acc, l) => acc + (Number(l.eat_grams) || 0), 0),
      totalMl: targetLogs.reduce((acc, l) => acc + (Number(l.drink_ml) || 0), 0),
      hasGramsInput,
      hasMlInput,
      hasWater,
      hasMeal,
      hasSnack,
      restList,
      walkList,
      totalPee: targetLogs.reduce((acc, l) => acc + (Array.isArray(l.pee_records) ? l.pee_records.length : 0), 0),
      totalPoop: targetLogs.reduce((acc, l) => acc + (Array.isArray(l.poop_records) ? l.poop_records.length : 0), 0),
    };
  }, [logs, summaryTargetDate]);

  return (
    <div className="space-y-4">
      {!hideHeaderSummary && (
        <div className="bg-white rounded-3xl p-4 border border-[#E8DFD3] shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-[#9E5B53] bg-[#F7ECEA] px-2.5 py-0.5 rounded-full">
                正向低壓{dog.service_type === 'daycare' ? '安親' : '住宿'}日記
              </span>
              <h2 className="text-lg font-extrabold text-[#4A3828] mt-1">{dog.name} 的日常紀錄</h2>
            </div>
            <div className="text-right text-xs text-[#8C6D53]">
              <div className="font-bold text-[#4A3828]">{dog.room}</div>
              <div>{dog.breed}</div>
            </div>
          </div>

          {!showStaffAudit && (
            <>
              <div className="text-[11px] text-[#8C6D53] font-bold">
                📊 {summaryTargetDate === getLocalTodayStr() ? '今日' : summaryTargetDate} 數據累計
              </div>
              <div className="grid grid-cols-4 gap-2">
                <div className="p-2.5 rounded-2xl bg-[#FAF7F2] text-center border border-[#EAE0D2]">
                  <div className="text-[10px] text-[#8C6D53]">進食累計</div>
                  <div className="text-sm font-extrabold text-[#7C5E44] mt-0.5">
                    {summaryStats.hasGramsInput ? `${summaryStats.totalGrams}g` : '依分裝回報'}
                  </div>
                </div>
                <div className="p-2.5 rounded-2xl bg-[#EDF3EF] text-center border border-[#D3E2D8]">
                  <div className="text-[10px] text-[#4E6E5A]">喝水累計</div>
                  <div className="text-sm font-extrabold text-[#4E6E5A] mt-0.5">
                    {summaryStats.hasMlInput ? `${summaryStats.totalMl}ml` : '依狀態回報'}
                  </div>
                </div>
                <div className="p-2.5 rounded-2xl bg-[#FAF7F2] text-center border border-[#EAE0D2]">
                  <div className="text-[10px] text-[#8C6D53]">尿尿次數</div>
                  <div className="text-sm font-extrabold text-[#4A3828] mt-0.5">{summaryStats.totalPee}次</div>
                </div>
                <div className="p-2.5 rounded-2xl bg-[#FAF7F2] text-center border border-[#EAE0D2]">
                  <div className="text-[10px] text-[#8C6D53]">大便次數</div>
                  <div className="text-sm font-extrabold text-[#4A3828] mt-0.5">{summaryStats.totalPoop}次</div>
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-[#FAF7F2] border border-[#EAE0D2] text-xs space-y-1.5 text-[#4A3828]">
                <div className="font-extrabold text-[#7C5E44]">📋 本次照護重點摘要</div>
                <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                  <div>💧 喝水：<strong>{summaryStats.hasWater ? '有' : '尚無'}</strong></div>
                  <div>🦴 零食：<strong>{summaryStats.hasSnack ? '有' : '尚無'}</strong></div>
                  <div>🍚 吃飯：<strong>{summaryStats.hasMeal ? '有' : '尚無'}</strong></div>
                </div>
                <div className="text-[11px]">
                  😴 休息狀況：{summaryStats.restList.length > 0 ? summaryStats.restList.join('、') : '尚無紀錄'}
                </div>
                <div className="text-[11px]">
                  🐾 散步狀況：{summaryStats.walkList.length > 0 ? summaryStats.walkList.join('、') : '尚無紀錄'}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {enableDateFilter && availableDates.length > 0 && (
        <div className="bg-white rounded-2xl p-3 border border-[#E8DFD3] shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-[#5C4938] flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#7C5E44]" />
              {selectedDate === 'ALL'
                ? `目前檢視全部日期（共 ${availableDates.length} 天）`
                : `目前僅顯示 ${selectedDate === getLocalTodayStr() ? '今天' : selectedDate}（省流量模式）`}
            </span>
            {sortOrder === 'asc' && (
              <span className="text-[10px] text-[#8C6D53]">時間軸：從早到晚</span>
            )}
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {availableDates.map((d) => {
              const count = logs.filter((l) => (l.log_date || l.created_at?.slice(0, 10)) === d).length;
              const active = selectedDate === d;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setSelectedDate(d)}
                  className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                    active
                      ? 'bg-[#7C5E44] text-white border-[#7C5E44]'
                      : 'bg-[#FAF7F2] text-[#5C4938] border-[#E3D7C6] hover:bg-[#F2ECE1]'
                  }`}
                >
                  {d === getLocalTodayStr() ? `今天 (${d.slice(5)})` : d} · {count}筆
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setSelectedDate('ALL')}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                selectedDate === 'ALL'
                  ? 'bg-[#7C5E44] text-white border-[#7C5E44]'
                  : 'bg-[#FAF7F2] text-[#8C6D53] border-[#E3D7C6] hover:bg-[#F2ECE1]'
              }`}
            >
              全部日期（{logs.length}）
            </button>
          </div>
        </div>
      )}

      {displayedLogs.length === 0 ? (
        <div className="bg-white rounded-3xl p-8 border border-[#E8DFD3] text-center text-xs text-[#8C6D53]">
          {selectedDate === getLocalTodayStr()
            ? '今天尚未有照護紀錄，照護員完成第一筆回報後會立即顯示在這裡！（可點上方日期按鈕查看其他天）'
            : '目前尚未有照護紀錄，照護員完成第一筆回報後會立即顯示在這裡！'}
        </div>
      ) : (
        <div className="space-y-3 relative before:absolute before:left-4 before:top-4 before:bottom-4 before:w-0.5 before:bg-[#E3D7C6]">
          {displayedLogs.map((log) => (
            <div key={log.id} className="relative pl-10">
              <span className="absolute left-2.5 top-5 w-3.5 h-3.5 rounded-full bg-[#C98A82] border-4 border-[#FAF7F2]" />
              <div className="bg-white rounded-3xl p-4 border border-[#E8DFD3] shadow-sm space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-extrabold text-[#7C5E44] bg-[#F5EFE6] px-2.5 py-0.5 rounded-full">
                      {log.period_label}
                    </span>
                    <span className="text-[11px] text-[#8C6D53] ml-2">
                      {log.log_date}{log.period_time ? ` · ${log.period_time}` : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {showStaffAudit && (
                      <span className="text-[10px] text-[#9E5B53] font-bold">記錄者：{log.staff_name}</span>
                    )}
                    {allowEditDelete && (
                      <>
                        <button
                          type="button"
                          onClick={() => onEditLog && onEditLog(log)}
                          className="text-[11px] px-2 py-0.5 rounded-lg bg-[#FAF7F2] border border-[#D8C8B4] text-[#7C5E44] font-bold hover:bg-[#EFE7DC]"
                        >
                          修改
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteLog && onDeleteLog(log)}
                          className="text-[11px] px-2 py-0.5 rounded-lg bg-[#F7ECEA] text-[#9E5B53] font-bold hover:bg-[#F0DCD9]"
                        >
                          刪除
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(log.activity_tags || []).map((t) => (
                    <span key={t} className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#FAF7F2] border border-[#E3D7C6] text-[#5C4938] font-medium">
                      ✨ {t}
                    </span>
                  ))}
                  {(log.eat_status || log.eat_grams > 0) && (
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#F5EFE6] text-[#7C5E44] font-bold">
                      🍚 {log.eat_status ? `${log.eat_status}` : '進食紀錄'}{log.eat_grams > 0 ? ` (${log.eat_grams}g)` : ''}
                    </span>
                  )}
                  {(log.drink_status || log.drink_ml > 0) && (
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#EDF3EF] text-[#4E6E5A] font-bold">
                      💧 {log.drink_status ? `${log.drink_status}` : '喝水紀錄'}{log.drink_ml > 0 ? ` (${log.drink_ml}ml)` : ''}
                    </span>
                  )}
                  {log.snack_status && (
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#F7ECEA] text-[#9E5B53] font-bold">
                      🦴 {log.snack_status}
                    </span>
                  )}
                  {log.rest_status && (
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#EDF3EF] text-[#4E6E5A] font-bold">
                      😴 {log.rest_status}
                    </span>
                  )}
                </div>

                {((log.pee_records && log.pee_records.length > 0) ||
                  (log.poop_records && log.poop_records.length > 0) ||
                  (log.special_care && log.special_care.length > 0) ||
                  (log.daycare_assessment && log.daycare_assessment.length > 0) ||
                  (log.walk_assessment && log.walk_assessment.length > 0) ||
                  log.suggested_next_hours) && (
                  <div className="p-2.5 rounded-2xl bg-[#FAF7F2] text-xs space-y-1 text-[#5C4938]">
                    {log.pee_records?.length > 0 && (
                      <div>💦 尿尿：{log.pee_records.map((p, i) => `第${i + 1}次(${p})`).join('、')}</div>
                    )}
                    {log.poop_records?.length > 0 && (
                      <div>💩 大便：{log.poop_records.map((p, i) => `第${i + 1}次(${p})`).join('、')}</div>
                    )}
                    {log.special_care?.length > 0 && (
                      <div className="text-[#9E5B53] font-bold">🩺 特殊照護：{log.special_care.join('、')}</div>
                    )}
                    {(log.daycare_assessment?.length > 0 || log.suggested_next_hours) && (
                      <div className="text-[#4E6E5A] font-bold">
                        📌 安親評估：{log.daycare_assessment?.join('、') || '已記錄'}
                        {log.suggested_next_hours ? `（下次建議：${formatSuggestedNext(log.suggested_next_hours)}）` : ''}
                      </div>
                    )}
                    {log.walk_assessment?.length > 0 && (
                      <div className="text-[#7C5E44] font-bold">
                        🐾 散步評估：{log.walk_assessment.join('、')}
                      </div>
                    )}
                  </div>
                )}

                {log.note && <p className="text-xs text-[#4A3828] leading-relaxed">{log.note}</p>}

                {log.media_files?.length > 0 && (
                  <div className={`grid gap-2 ${log.media_files.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
                    {log.media_files.map((m, idx) => (
                      <div
                        key={idx}
                        onClick={() => onOpenLightbox(log.media_files, idx)}
                        className="relative rounded-2xl overflow-hidden bg-black/5 cursor-pointer aspect-video border border-[#EAE0D2]"
                      >
                        {m.type === 'video' ? (
                          <video src={m.url} controls className="w-full h-full object-cover" onClick={(e) => e.stopPropagation()} />
                        ) : (
                          <img src={m.url} alt="" className="w-full h-full object-cover hover:scale-105 transition" />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// 燈箱輪播元件
function LightboxModal({ lightbox, onClose, setLightbox }) {
  if (!lightbox.open || !lightbox.items.length) return null;
  const current = lightbox.items[lightbox.index];
  return (
    <div className="fixed inset-0 bg-black/90 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <button type="button" onClick={onClose} className="absolute top-4 right-4 text-white p-2">
        <X className="w-6 h-6" />
      </button>
      {lightbox.items.length > 1 && (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setLightbox((prev) => ({ ...prev, index: (prev.index - 1 + prev.items.length) % prev.items.length }));
            }}
            className="absolute left-3 text-white bg-white/15 p-2 rounded-full"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setLightbox((prev) => ({ ...prev, index: (prev.index + 1) % prev.items.length }));
            }}
            className="absolute right-3 text-white bg-white/15 p-2 rounded-full"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        </>
      )}
      <div className="max-w-3xl max-h-[85vh]" onClick={(e) => e.stopPropagation()}>
        {current.type === 'video' ? (
          <video src={current.url} controls autoPlay className="max-h-[80vh] rounded-2xl" />
        ) : (
          <img src={current.url} alt="" className="max-h-[80vh] rounded-2xl object-contain" />
        )}
      </div>
    </div>
  );
}
