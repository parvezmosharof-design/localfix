'use client';

import React, { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogOut,
  Moon,
  Sun,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useAppPreferences } from './AppProviders';
import { DemoRoleSwitcher } from './DemoRoleSwitcher';
import { UserAvatar } from './UserAvatar';
import type { UserRole } from '@/lib/schema-types';

export interface ProfileDataModel {
  id: number;
  name: string;
  email: string;
  phone: string;
  avatarUrl: string;
  role: UserRole;
  city: string;
  address: string;
  serviceArea: string;
  bio: string;
}

async function compressAvatarFile(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Invalid image file.'));
      el.src = objectUrl;
    });

    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not process image.');
    }

    // Center-crop square and paint solid white background for PNG/WebP transparency.
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, size, size);
    const minSide = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const sx = ((img.naturalWidth || img.width) - minSide) / 2;
    const sy = ((img.naturalHeight || img.height) - minSide) / 2;
    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

    let dataUrl = canvas.toDataURL('image/jpeg', 0.8);
    if (dataUrl.length > 78_000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.68);
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function ProfileClient({ initialProfile }: { initialProfile: ProfileDataModel }) {
  const router = useRouter();
  const { lang, setLang, theme, toggleTheme, t } = useAppPreferences();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState(initialProfile.name);
  const [phone, setPhone] = useState(initialProfile.phone);
  const [avatarUrl, setAvatarUrl] = useState(initialProfile.avatarUrl);
  const [city, setCity] = useState(initialProfile.city);
  const [address, setAddress] = useState(initialProfile.address);
  const [serviceArea, setServiceArea] = useState(initialProfile.serviceArea);
  const [bio, setBio] = useState(initialProfile.bio);

  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [savingPw, setSavingPw] = useState(false);
  const [pwFeedback, setPwFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  async function saveAvatarPatch(nextAvatar: string | null, successText: string) {
    setFeedback(null);
    setUploadingPhoto(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          name: name.trim() || initialProfile.name,
          phone,
          city,
          address,
          serviceArea,
          bio,
          avatarUrl: nextAvatar,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        avatarUrl?: string;
      } | null;
      if (!res.ok || !data?.ok) {
        setFeedback({ type: 'err', text: data?.error || 'Could not update profile photo.' });
      } else {
        setAvatarUrl(data.avatarUrl ?? '');
        setFeedback({ type: 'ok', text: successText });
        router.refresh();
      }
    } catch {
      setFeedback({ type: 'err', text: 'Network error while saving photo.' });
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handlePhotoSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setFeedback({ type: 'err', text: 'Unsupported photo format. Use JPG, PNG, or WebP.' });
      return;
    }

    try {
      setUploadingPhoto(true);
      const compressed = await compressAvatarFile(file);
      setAvatarUrl(compressed);
      await saveAvatarPatch(compressed, t('Profile photo updated!'));
    } catch {
      setFeedback({ type: 'err', text: 'Could not read selected image file.' });
      setUploadingPhoto(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setFeedback(null);
    setSaving(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          name,
          phone,
          city,
          address,
          serviceArea,
          bio,
          avatarUrl: avatarUrl !== '' ? avatarUrl : null,
        }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !data?.ok) {
        setFeedback({ type: 'err', text: data?.error || 'Could not update profile.' });
      } else {
        setFeedback({ type: 'ok', text: t('Profile updated!') });
        router.refresh();
      }
    } catch {
      setFeedback({ type: 'err', text: 'Network error while saving profile.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (savingPw) return;
    setPwFeedback(null);

    if (newPassword.length < 6) {
      setPwFeedback({ type: 'err', text: 'New password must be at least 6 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwFeedback({ type: 'err', text: 'New password and confirm password do not match.' });
      return;
    }

    setSavingPw(true);
    try {
      const res = await fetch('/api/profile/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !data?.ok) {
        setPwFeedback({ type: 'err', text: data?.error || 'Could not update password.' });
      } else {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setPwFeedback({ type: 'ok', text: t('Password updated successfully.') });
      }
    } catch {
      setPwFeedback({ type: 'err', text: 'Network error while updating password.' });
    } finally {
      setSavingPw(false);
    }
  }

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    } finally {
      router.push('/login');
      router.refresh();
    }
  }

  const roleBadgeLabel =
    initialProfile.role === 'admin'
      ? t('Admin')
      : initialProfile.role === 'provider'
        ? t('Provider')
        : t('Customer');

  return (
    <div className="mx-auto max-w-xl space-y-5">
      {/* User Summary & Avatar Uploader Card */}
      <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:p-6">
        <div className="flex items-center gap-4">
          <UserAvatar name={name} avatarUrl={avatarUrl} size="xl" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-xl font-extrabold text-slate-900 dark:text-white">
                {name}
              </h1>
              <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-extrabold text-blue-800 dark:bg-blue-500/20 dark:text-blue-300">
                {roleBadgeLabel}
              </span>
            </div>
            <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
              {initialProfile.email}
            </p>
            <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">
              {t('JPG, PNG or WebP · resized to 256×256')}
            </p>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handlePhotoSelected}
          className="hidden"
        />

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={uploadingPhoto}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-blue-200 bg-blue-50 px-4 text-xs font-extrabold text-blue-700 transition hover:bg-blue-100 disabled:opacity-60 dark:border-blue-800/60 dark:bg-blue-950/40 dark:text-blue-300"
          >
            {uploadingPhoto ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Camera className="h-4 w-4" />
            )}
            <span>{uploadingPhoto ? t('Uploading...') : t('Upload Photo')}</span>
          </button>

          {avatarUrl !== '' && (
            <button
              type="button"
              disabled={uploadingPhoto}
              onClick={() => saveAvatarPatch(null, t('Profile photo removed.'))}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 text-xs font-extrabold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60 dark:border-rose-800/50 dark:bg-rose-950/40 dark:text-rose-300"
            >
              <Trash2 className="h-4 w-4" />
              <span>{t('Remove photo')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Quick Switch Demo Role */}
      <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-soft dark:border-slate-800 dark:bg-navy-900">
        <DemoRoleSwitcher currentRole={initialProfile.role} currentEmail={initialProfile.email} />
      </div>

      {/* Quick Language & Theme Controls */}
      <div className="grid grid-cols-2 gap-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-soft dark:border-slate-800 dark:bg-navy-900">
        <div className="space-y-1.5">
          <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
            {t('Language')}
          </div>
          <div className="inline-flex w-full rounded-2xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setLang('bn')}
              className={`min-h-[40px] flex-1 rounded-xl text-xs font-extrabold transition ${
                lang === 'bn'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              বাংলা
            </button>
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`min-h-[40px] flex-1 rounded-xl text-xs font-extrabold transition ${
                lang === 'en'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              EN
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-xs font-bold text-slate-500 dark:text-slate-400">{t('Theme')}</div>
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 text-xs font-extrabold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-amber-300"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="h-4 w-4" />
                <span>{t('Light Mode')}</span>
              </>
            ) : (
              <>
                <Moon className="h-4 w-4" />
                <span>{t('Dark Mode')}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Editable Profile Form */}
      <form
        onSubmit={handleSave}
        className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:p-6"
      >
        <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
          {t('Profile')}
        </h2>

        {feedback && (
          <div
            role={feedback.type === 'err' ? 'alert' : 'status'}
            className={`flex items-center gap-2 rounded-2xl border p-3.5 text-sm font-bold ${
              feedback.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-200'
                : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200'
            }`}
          >
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <XCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
            {t('Full name')}
          </label>
          <input
            type="text"
            required
            minLength={3}
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-base text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
            {t('Contact phone')}
          </label>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="017XXXXXXXX"
            className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-base text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
        </div>

        {(initialProfile.role === 'customer' || initialProfile.role === 'provider') && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
                {t('City / Area')}
              </label>
              <input
                type="text"
                maxLength={100}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-base text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
                {t('Street address')}
              </label>
              <input
                type="text"
                maxLength={500}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-base text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>
        )}

        {initialProfile.role === 'provider' && (
          <>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
                {t('Service areas you cover')}
              </label>
              <input
                type="text"
                maxLength={255}
                value={serviceArea}
                onChange={(e) => setServiceArea(e.target.value)}
                className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-base text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
                {t('Bio / About you')}
              </label>
              <textarea
                rows={3}
                maxLength={1000}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-base text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-3 text-base font-extrabold text-white shadow-sm hover:brightness-110 disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-5 w-5 animate-spin" /> : <span>{t('Save Changes')}</span>}
        </button>
      </form>

      {/* Change Password Card */}
      <form
        onSubmit={handleChangePassword}
        className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:p-6"
      >
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
            {t('Change Password')}
          </h2>
        </div>

        {pwFeedback && (
          <div
            role={pwFeedback.type === 'err' ? 'alert' : 'status'}
            className={`flex items-center gap-2 rounded-2xl border p-3.5 text-sm font-bold ${
              pwFeedback.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-200'
                : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200'
            }`}
          >
            {pwFeedback.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <XCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{pwFeedback.text}</span>
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
            {t('Current password')}
          </label>
          <div className="relative">
            <input
              type={showCurrentPw ? 'text' : 'password'}
              required
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="••••••••"
              className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white py-2.5 pl-4 pr-12 text-base text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <button
              type="button"
              onClick={() => setShowCurrentPw((v) => !v)}
              aria-label={showCurrentPw ? 'Hide password' : 'Show password'}
              className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              {showCurrentPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
              {t('New password')}
            </label>
            <div className="relative">
              <input
                type={showNewPw ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder={t('Minimum 6 characters')}
                className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white py-2.5 pl-4 pr-12 text-base text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <button
                type="button"
                onClick={() => setShowNewPw((v) => !v)}
                aria-label={showNewPw ? 'Hide password' : 'Show password'}
                className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                {showNewPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
              {t('Confirm new password')}
            </label>
            <div className="relative">
              <input
                type={showConfirmPw ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white py-2.5 pl-4 pr-12 text-base text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPw((v) => !v)}
                aria-label={showConfirmPw ? 'Hide password' : 'Show password'}
                className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                {showConfirmPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={savingPw}
          className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl border border-indigo-200 bg-indigo-600 px-5 py-3 text-base font-extrabold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
        >
          {savingPw ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>{t('Updating...')}</span>
            </>
          ) : (
            <span>{t('Update Password')}</span>
          )}
        </button>
      </form>

      {/* Clear Red Logout Button */}
      <button
        type="button"
        disabled={loggingOut}
        onClick={handleLogout}
        className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-rose-600 px-5 py-3 text-base font-extrabold text-white shadow-md transition hover:bg-rose-700 disabled:opacity-60"
      >
        {loggingOut ? <Loader2 className="h-5 w-5 animate-spin" /> : <LogOut className="h-5 w-5" />}
        <span>{t('Sign out')}</span>
      </button>
    </div>
  );
}
