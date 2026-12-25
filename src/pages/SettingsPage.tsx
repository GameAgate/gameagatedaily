import { useEffect, useState } from 'react';
import { Download, Link2, LogOut, Plus, Trash2, Upload } from 'lucide-react';
import { useStudyFlow } from '../context/StudyFlowContext';
import {
  TAG_COLOR_PALETTE,
  type DateFormatOption,
} from '../types/studyflow';
import { validateBackupPayload, type StudyFlowExportPayload } from '../utils/backup';
import { MAX_BACKUP_FILE_BYTES } from '../utils/security';
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  INPUT_CLASS,
  LABEL_CLASS,
  Modal,
  TagBadge,
} from '../components/SharedUI';

export function SettingsPage() {
  const {
    profile,
    user,
    tags,
    saveProfile,
    addTag,
    editTag,
    removeTag,
    calendarConnected,
    connectGoogleCalendar,
    buildExportPayload,
    importBackup,
    signOut,
    confirmAction,
    notify,
  } = useStudyFlow();

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [defaultPassScore, setDefaultPassScore] = useState(String(profile?.defaultPassScore ?? 60));
  const [excellentMin, setExcellentMin] = useState(String(profile?.badgeExcellentMin ?? 80));
  const [veryGoodMin, setVeryGoodMin] = useState(String(profile?.badgeVeryGoodMin ?? 70));
  const [passMin, setPassMin] = useState(String(profile?.badgePassMin ?? 60));
  const [dateFormat, setDateFormat] = useState<DateFormatOption>(profile?.dateFormat || 'YYYY/MM/DD');
  const [timezone, setTimezone] = useState(profile?.timezone || 'Asia/Taipei');
  const [savingPrefs, setSavingPrefs] = useState(false);

  // Tag creator
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState(TAG_COLOR_PALETTE[7].value);

  // Import dialog state
  const [importCandidate, setImportCandidate] = useState<{
    payload: StudyFlowExportPayload;
    summaryText: string;
  } | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'overwrite'>('merge');

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName || '');
    setDefaultPassScore(String(profile.defaultPassScore ?? 60));
    setExcellentMin(String(profile.badgeExcellentMin ?? 80));
    setVeryGoodMin(String(profile.badgeVeryGoodMin ?? 70));
    setPassMin(String(profile.badgePassMin ?? 60));
    setDateFormat(profile.dateFormat || 'YYYY/MM/DD');
    setTimezone(profile.timezone || 'Asia/Taipei');
  }, [profile]);

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    const ex = Number(excellentMin);
    const vg = Number(veryGoodMin);
    const ps = Number(passMin);
    if (!(ex > vg && vg > ps && ps >= 0 && ex <= 100)) {
      notify('error', '徽章門檻須符合：極好 > 非常好 > 通過 ≥ 0');
      return;
    }
    setSavingPrefs(true);
    try {
      await saveProfile({
        displayName: displayName.trim() || '學習者',
        defaultPassScore: Math.max(0, Math.min(100, Number(defaultPassScore) || 60)),
        badgeExcellentMin: ex,
        badgeVeryGoodMin: vg,
        badgePassMin: ps,
        dateFormat,
        timezone,
      });
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleCreateTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTagName.trim()) return;
    await addTag({ name: newTagName.trim(), color: newTagColor, category: 'admin' });
    setNewTagName('');
  };

  const handleExport = () => {
    const payload = buildExportPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `studyflow-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('success', '已匯出 JSON 備份檔');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_BACKUP_FILE_BYTES) {
      notify('error', '備份檔案過大（上限 5MB）');
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = validateBackupPayload(parsed);
      if (!res.valid || !res.data || !res.summary) {
        notify('error', res.error || '備份格式驗證失敗');
        return;
      }
      setImportCandidate({
        payload: res.data,
        summaryText: `學期 ${res.summary.semesters}、課程 ${res.summary.courses}、評分 ${res.summary.assessments}、任務 ${res.summary.tasks}、事件 ${res.summary.events}、筆記 ${res.summary.notes}、標籤 ${res.summary.tags}`,
      });
      setImportMode('merge');
    } catch {
      notify('error', '無法解析 JSON 檔案');
    }
  };

  const adminTags = tags.filter((t) => t.category === 'admin');
  const courseTags = tags.filter((t) => t.category === 'course');

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">設定</h1>
        <p className="text-xs text-gray-500 mt-1">管理個人偏好、成績徽章門檻、標籤與資料備份</p>
      </div>

      {/* Profile & Preferences */}
      <form onSubmit={handleSavePrefs} className="sf-card p-6 space-y-5">
        <h2 className="text-sm font-semibold text-gray-900">個人資料與成績標準</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={LABEL_CLASS}>顯示名稱</label>
            <input className={INPUT_CLASS} value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </div>
          <div>
            <label className={LABEL_CLASS}>帳號信箱</label>
            <input className={`${INPUT_CLASS} bg-gray-50 text-gray-500`} value={user?.email || ''} disabled />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className={LABEL_CLASS}>預設及格</label>
            <input type="number" min="0" max="100" className={`${INPUT_CLASS} tabular-nums`} value={defaultPassScore} onChange={(e) => setDefaultPassScore(e.target.value)} />
          </div>
          <div>
            <label className={LABEL_CLASS}>極好（紫）≥</label>
            <input type="number" min="0" max="100" className={`${INPUT_CLASS} tabular-nums`} value={excellentMin} onChange={(e) => setExcellentMin(e.target.value)} />
          </div>
          <div>
            <label className={LABEL_CLASS}>非常好（藍）≥</label>
            <input type="number" min="0" max="100" className={`${INPUT_CLASS} tabular-nums`} value={veryGoodMin} onChange={(e) => setVeryGoodMin(e.target.value)} />
          </div>
          <div>
            <label className={LABEL_CLASS}>通過（綠）≥</label>
            <input type="number" min="0" max="100" className={`${INPUT_CLASS} tabular-nums`} value={passMin} onChange={(e) => setPassMin(e.target.value)} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={LABEL_CLASS}>日期格式</label>
            <select
              className={INPUT_CLASS}
              value={dateFormat}
              onChange={(e) => setDateFormat(e.target.value as DateFormatOption)}
            >
              <option value="YYYY/MM/DD">YYYY/MM/DD</option>
              <option value="YYYY-MM-DD">YYYY-MM-DD</option>
              <option value="MM/DD/YYYY">MM/DD/YYYY</option>
            </select>
          </div>
          <div>
            <label className={LABEL_CLASS}>時區</label>
            <select className={INPUT_CLASS} value={timezone} onChange={(e) => setTimezone(e.target.value)}>
              <option value="Asia/Taipei">Asia/Taipei（台灣）</option>
              <option value="Asia/Tokyo">Asia/Tokyo（日本）</option>
              <option value="UTC">UTC</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end">
          <button type="submit" disabled={savingPrefs} className={BTN_PRIMARY}>
            {savingPrefs ? '儲存中...' : '儲存設定'}
          </button>
        </div>
      </form>

      {/* Shared Tag Management */}
      <div className="sf-card p-6 space-y-5">
        <h2 className="text-sm font-semibold text-gray-900">全站共用標籤管理</h2>

        <form onSubmit={handleCreateTag} className="flex flex-wrap items-center gap-2.5">
          <input
            className={`${INPUT_CLASS} flex-1 min-w-[160px]`}
            placeholder="新增行政／個人標籤..."
            value={newTagName}
            onChange={(e) => setNewTagName(e.target.value)}
            maxLength={60}
          />
          <div className="flex items-center gap-1.5">
            {TAG_COLOR_PALETTE.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => setNewTagColor(c.value)}
                aria-label={`標籤顏色 ${c.name}`}
                className={`w-6 h-6 rounded-md border-2 cursor-pointer ${
                  newTagColor === c.value ? 'border-gray-900' : 'border-transparent'
                }`}
                style={{ backgroundColor: c.value }}
              />
            ))}
          </div>
          <button type="submit" className={BTN_PRIMARY}>
            <Plus className="w-4 h-4" />
            新增
          </button>
        </form>

        <div className="space-y-3">
          <p className="text-xs font-medium text-gray-500">行政與個人標籤</p>
          <div className="flex flex-wrap gap-2">
            {adminTags.map((tag) => (
              <div
                key={tag.id}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#F8F9FB] border border-gray-100"
              >
                <TagBadge tag={tag} size="xs" />
                <select
                  value={tag.color}
                  onChange={(e) => void editTag(tag.id, { color: e.target.value })}
                  aria-label={`修改 ${tag.name} 顏色`}
                  className="text-[11px] bg-transparent text-gray-500 cursor-pointer focus:outline-none"
                >
                  {TAG_COLOR_PALETTE.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    confirmAction({
                      title: `刪除標籤「${tag.name}」`,
                      description: '使用此標籤的任務、事件與筆記將會改為未分類。',
                      confirmLabel: '刪除',
                      destructive: true,
                      onConfirm: () => removeTag(tag.id),
                    })
                  }
                  aria-label={`刪除 ${tag.name}`}
                  className="text-gray-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-gray-100">
          <p className="text-xs font-medium text-gray-500">科目標籤（與課程名稱及顏色自動同步）</p>
          {courseTags.length === 0 ? (
            <p className="text-xs text-gray-400">尚未建立任何課程</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {courseTags.map((t) => (
                <TagBadge key={t.id} tag={t} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Google Calendar Status */}
      <div className="sf-card p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${calendarConnected ? 'bg-emerald-50 text-emerald-600' : 'bg-gray-100 text-gray-500'}`}>
            <Link2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-gray-900">Google Calendar</h2>
            <p className="text-xs text-gray-500">
              {calendarConnected
                ? `已連接（${profile?.googleCalendarName || '主日曆'}）`
                : '尚未連接或授權已過期'}
            </p>
          </div>
        </div>
        <button type="button" onClick={() => void connectGoogleCalendar()} className={BTN_SECONDARY}>
          {calendarConnected ? '重新授權' : '連接日曆'}
        </button>
      </div>

      {/* Backup Export / Import */}
      <div className="sf-card p-6 space-y-4">
        <h2 className="text-sm font-semibold text-gray-900">資料匯出與匯入</h2>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={handleExport} className={BTN_SECONDARY}>
            <Download className="w-4 h-4" />
            匯出 JSON 備份
          </button>
          <label className={BTN_SECONDARY}>
            <Upload className="w-4 h-4" />
            匯入 JSON 備份
            <input type="file" accept="application/json,.json" className="hidden" onChange={handleImportFile} />
          </label>
        </div>
      </div>

      {/* Account Sign Out */}
      <div className="sf-card p-6 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-gray-900">帳號登出</h2>
          <p className="text-xs text-gray-500">登出目前裝置的 Google 帳號</p>
        </div>
        <button
          type="button"
          onClick={() =>
            confirmAction({
              title: '確認登出',
              description: '確定要登出 StudyFlow 嗎？',
              confirmLabel: '登出',
              onConfirm: signOut,
            })
          }
          className={BTN_SECONDARY}
        >
          <LogOut className="w-4 h-4" />
          登出
        </button>
      </div>

      {/* Import Confirmation Modal */}
      {importCandidate && (
        <Modal open onClose={() => setImportCandidate(null)} title="確認匯入備份" size="sm">
          <div className="space-y-4">
            <p className="text-xs text-gray-600 leading-relaxed">
              驗證成功！檔案包含：{importCandidate.summaryText}。
            </p>
            <div className="space-y-2">
              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-gray-200 cursor-pointer">
                <input
                  type="radio"
                  name="import-mode"
                  checked={importMode === 'merge'}
                  onChange={() => setImportMode('merge')}
                />
                <div>
                  <p className="text-sm font-medium text-gray-900">合併匯入（推薦）</p>
                  <p className="text-xs text-gray-500">保留現有資料，新增或更新同 ID 項目</p>
                </div>
              </label>
              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-gray-200 cursor-pointer">
                <input
                  type="radio"
                  name="import-mode"
                  checked={importMode === 'overwrite'}
                  onChange={() => setImportMode('overwrite')}
                />
                <div>
                  <p className="text-sm font-medium text-rose-700">覆蓋還原</p>
                  <p className="text-xs text-gray-500">清除目前資料後完整還原備份</p>
                </div>
              </label>
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button type="button" onClick={() => setImportCandidate(null)} className={BTN_SECONDARY}>
                取消
              </button>
              <button
                type="button"
                onClick={async () => {
                  const data = importCandidate.payload;
                  setImportCandidate(null);
                  await importBackup(data, importMode);
                }}
                className={BTN_PRIMARY}
              >
                確認匯入
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
