export type Lang = 'en' | 'bn';
export type Theme = 'light' | 'dark';

export const DICTIONARY: Record<string, string> = {
  // Brand & Top Bar
  LocalFix: 'LocalFix',
  Home: 'হোম',
  Jobs: 'কাজ',
  'Find Pro': 'খুঁজুন',
  Services: 'সার্ভিস',
  Providers: 'প্রোভাইডার',
  Bookings: 'বুকিং',
  'My Services': 'সার্ভিস',
  Overview: 'ওভারভিউ',
  Profile: 'প্রোফাইল',
  More: 'আরও',
  Dashboard: 'ড্যাশবোর্ড',
  'Sign in': 'সাইন ইন',
  'Create account': 'অ্যাকাউন্ট খুলুন',
  'Sign out': 'সাইন আউট',
  Customer: 'গ্রাহক',
  Provider: 'প্রোভাইডার',
  Admin: 'অ্যাডমিন',

  // Landing Hero & Actions
  'Trusted Local Marketplace · Dhaka': 'ঢাকা জুড়ে বিশ্বস্ত সেবা · লাইভ',
  'Book a trusted pro in minutes, without hassle.': 'কয়েক মিনিটেই বিশ্বস্ত প্রোভাইডার বুক করুন, ঝামেলা ছাড়াই।',
  'Electricians, plumbers, AC technicians & cleaners across Dhaka with clear BDT pricing and instant mobile booking.':
    'ঢাকা জুড়ে যাচাইকৃত ইলেকট্রিশিয়ান, প্লাম্বার, এসি টেকনিশিয়ান ও ক্লিনার — স্বচ্ছ মূল্য ও সহজ মোবাইল বুকিং।',
  'Open Dashboard': 'ড্যাশবোর্ডে যান',
  'Find a Service Pro': 'প্রোভাইডার খুঁজুন',
  'Join as a Pro': 'প্রোভাইডার হিসেবে যোগ দিন',
  'Popular Categories': 'জনপ্রিয় ক্যাটাগরি',
  'All Categories': 'সব ক্যাটাগরি',
  'Why LocalFix v2': 'কেন LocalFix v2',
  'Fast & Mobile-First': 'দ্রুত ও মোবাইল-বান্ধব',
  'Built for 1-hand smartphone use with clear Bengali & English labels.': 'এক হাতে ব্যবহারযোগ্য সহজ বাংলা ও ইংরেজি ইন্টারফেস।',
  'Verified Professionals': 'যাচাইকৃত প্রোভাইডার',
  'ID-checked local technicians across Dhaka neighborhoods.': 'ঢাকার প্রতিটি এলাকায় এনআইডি-যাচাইকৃত টেকনিশিয়ান।',
  'Same Supabase Database': 'বিদ্যমান ডেটাবেস সংযুক্ত',
  'Zero downtime upgrade with instant login for existing accounts.': 'আপনার পুরনো সব অ্যাকাউন্ট দিয়েই সরাসরি লগইন করুন।',

  // Categories
  Electrical: 'ইলেকট্রিক্যাল',
  Plumbing: 'প্লাম্বিং',
  'AC Repair': 'এসি মেরামত',
  Cleaning: 'ক্লিনিং',
  Painting: 'পেইন্টিং',
  Carpentry: 'কার্পেন্ট্রি',

  // Auth Pages
  'Sign in to LocalFix': 'LocalFix-এ সাইন ইন করুন',
  'Access your customer bookings, provider jobs, or admin tools.': 'আপনার বুকিং, কাজ বা অ্যাডমিন প্যানেল দেখুন।',
  'Email address': 'ইমেইল ঠিকানা',
  Password: 'পাসওয়ার্ড',
  'Confirm password': 'পাসওয়ার্ড নিশ্চিত করুন',
  'Full name': 'পুরো নাম',
  'Phone number (optional)': 'মোবাইল নম্বর (ঐচ্ছিক)',
  'City / Area': 'শহর / এলাকা',
  'Street address': 'বিস্তারিত ঠিকানা',
  'Service areas you cover': 'যে এলাকাগুলোতে সেবা দেন',
  'I want to book services': 'আমি সেবা নিতে চাই (গ্রাহক)',
  'I offer home services': 'আমি সেবা দিতে চাই (প্রোভাইডার)',
  'Signing in...': 'সাইন ইন হচ্ছে...',
  'Creating account...': 'অ্যাকাউন্ট তৈরি হচ্ছে...',
  "Don't have an account?": 'অ্যাকাউন্ট নেই?',
  'Already registered?': 'আগে থেকেই অ্যাকাউন্ট আছে?',
  'Quick Demo Sign-In': 'দ্রুত ডেমো লগইন',
  'Account created! Redirecting...': 'অ্যাকাউন্ট তৈরি হয়েছে! ড্যাশবোর্ডে নেওয়া হচ্ছে...',

  // Dashboard Shells (Phase 1)
  'Phase 1 Connected': 'ফেজ ১ সংযুক্ত',
  'Connected to Supabase PostgreSQL via Next.js App Router + stateless signed cookie auth.':
    'Next.js App Router ও নিরাপদ সেশন কুকির মাধ্যমে Supabase PostgreSQL-এর সাথে সংযুক্ত।',
  'Customer Dashboard': 'গ্রাহক ড্যাশবোর্ড',
  'Provider Dashboard': 'প্রোভাইডার ড্যাশবোর্ড',
  'Admin Overview': 'অ্যাডমিন ওভারভিউ',
  'Signed in as': 'লগইন করেছেন',
  Role: 'ভূমিকা',
  'Verification Status': 'যাচাই অবস্থা',
  'Online Status': 'অনলাইন অবস্থা',
  Online: 'অনলাইন',
  Offline: 'অফলাইন',
  Verified: 'যাচাইকৃত',
  Pending: 'অপেক্ষমাণ',
  Rejected: 'বাতিল',
  'Total Bookings': 'মোট বুকিং',
  'Active Services': 'সক্রিয় সেবা',
  'Active Users': 'সক্রিয় ব্যবহারকারী',
  'Pending Pros': 'অপেক্ষমাণ প্রো',
  'Next Steps in v2': 'পরবর্তী ধাপসমূহ',
};

export function translate(key: string, lang: Lang): string {
  if (lang !== 'bn') {
    return key;
  }
  return DICTIONARY[key] ?? key;
}
