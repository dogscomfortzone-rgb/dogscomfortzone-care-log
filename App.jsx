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
    if (!Array.isArray(selected) && allowDese
