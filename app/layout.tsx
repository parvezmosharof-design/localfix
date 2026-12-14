import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Script from 'next/script';
import { AppProviders } from '@/components/AppProviders';
import { AppShell } from '@/components/AppShell';
import { getSessionUser } from '@/lib/auth';
import { dbQuery, ensureCoreExtensions } from '@/lib/db';
import type { Lang, Theme } from '@/lib/i18n';
import type { SessionUser, UserRole } from '@/lib/schema-types';
import './globals.css';

export const metadata: Metadata = {
  title: 'LocalFix — Trusted Local Home Services in Dhaka',
  description:
    'Mobile-first home services platform connecting Dhaka households with verified electricians, plumbers, AC technicians, and cleaners.',
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const initialLang: Lang = cookieStore.get('lf_lang')?.value === 'bn' ? 'bn' : 'en';
  const initialTheme: Theme = cookieStore.get('lf_theme')?.value === 'dark' ? 'dark' : 'light';
  let user: SessionUser | null = await getSessionUser();

  if (user) {
    try {
      await ensureCoreExtensions();
      const fresh = await dbQuery<{
        name: string;
        phone: string | null;
        role: UserRole;
        status: string;
        avatar_url: string | null;
      }>('SELECT name, phone, role, status, avatar_url FROM public.users WHERE id = $1 LIMIT 1', [
        user.id,
      ]);
      const row = fresh.rows[0];
      if (!row || row.status !== 'active') {
        user = null;
      } else {
        user = {
          ...user,
          name: row.name,
          phone: row.phone,
          role: row.role,
          avatarUrl: row.avatar_url ?? null,
        };
      }
    } catch {
      // Keep cookie-derived session fallback if transient DB lookup fails on public pages.
    }
  }

  return (
    <html
      lang={initialLang}
      data-theme={initialTheme}
      className={initialTheme === 'dark' ? 'dark' : undefined}
      suppressHydrationWarning
    >
      <head>
        <meta name="theme-color" content="#0B1120" />
        <Script id="lf-init-prefs" strategy="beforeInteractive">
          {`(function(){try{var t=localStorage.getItem('lf_theme');if(t==='dark'||t==='light'){document.documentElement.classList.toggle('dark',t==='dark');document.documentElement.setAttribute('data-theme',t);document.cookie='lf_theme='+t+';path=/;max-age=31536000;SameSite=Lax';}var l=localStorage.getItem('lf_lang');if(l==='bn'||l==='en'){document.documentElement.lang=l;document.cookie='lf_lang='+l+';path=/;max-age=31536000;SameSite=Lax';}}catch(e){}})();`}
        </Script>
      </head>
      <body>
        <AppProviders initialLang={initialLang} initialTheme={initialTheme}>
          <AppShell user={user}>{children}</AppShell>
        </AppProviders>
      </body>
    </html>
  );
}
