export type Lang = 'en' | 'bn';
export type Theme = 'light' | 'dark';

export const DICTIONARY: Record<string, string> = {
  // Brand & Navigation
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

  // Landing Hero & Visual Categories
  'Trusted Local Marketplace · Dhaka': 'ঢাকা জুড়ে বিশ্বস্ত সেবা · লাইভ',
  'Book a trusted pro in minutes, without hassle.': 'কয়েক মিনিটেই বিশ্বস্ত প্রোভাইডার বুক করুন, ঝামেলা ছাড়াই।',
  'Electricians, plumbers, AC technicians & cleaners across Dhaka with clear BDT pricing and instant mobile booking.':
    'ঢাকা জুড়ে যাচাইকৃত ইলেকট্রিশিয়ান, প্লাম্বার, এসি টেকনিশিয়ান ও ক্লিনার — স্বচ্ছ মূল্য ও সহজ মোবাইল বুকিং।',
  'Find Nearby Pro': 'কাছের টেকনিশিয়ান খুঁজুন',
  'Browse Services': 'সব সার্ভিস দেখুন',
  'Open Dashboard': 'ড্যাশবোর্ডে যান',
  'Find a Service Pro': 'প্রোভাইডার খুঁজুন',
  'Join as a Pro': 'প্রোভাইডার হিসেবে যোগ দিন',
  'Popular Categories': 'জনপ্রিয় ক্যাটাগরি',
  'All Categories': 'সব ক্যাটাগরি',
  'Why LocalFix v2': 'কেন LocalFix v2',
  'Fast & Mobile-First': 'দ্রুত ও মোবাইল-বান্ধব',
  'Built for 1-hand smartphone use with clear Bengali & English labels.':
    'এক হাতে ব্যবহারযোগ্য সহজ বাংলা ও ইংরেজি ইন্টারফেস।',
  'Verified Professionals': 'যাচাইকৃত প্রোভাইডার',
  'ID-checked local technicians across Dhaka neighborhoods.':
    'ঢাকার প্রতিটি এলাকায় এনআইডি-যাচাইকৃত টেকনিশিয়ান।',
  'Same Supabase Database': 'বিদ্যমান ডেটাবেস সংযুক্ত',
  'Zero downtime upgrade with instant login for existing accounts.':
    'আপনার পুরনো সব অ্যাকাউন্ট দিয়েই সরাসরি লগইন করুন।',

  // Categories
  Electrical: 'ইলেকট্রিক্যাল',
  Plumbing: 'প্লাম্বিং',
  'AC Repair': 'এসি মেরামত',
  Cleaning: 'ক্লিনিং',
  Mechanic: 'মেকানিক',
  Painting: 'পেইন্টিং',
  Carpentry: 'কার্পেন্ট্রি',

  // /services page
  'Service Catalogue': 'সার্ভিস তালিকা',
  'Pick a service to see nearby verified pros with upfront BDT rates.':
    'সার্ভিস বেছে নিয়ে কাছের যাচাইকৃত প্রোভাইডার ও নির্ধারিত মূল্য দেখুন।',
  All: 'সব',
  'Search services...': 'সার্ভিস খুঁজুন...',
  From: 'শুরু',
  'Book Now': 'বুক করুন',
  pros: 'জন প্রো',
  min: 'মিনিট',
  'No services matched your search.': 'আপনার খোঁজা কোনো সার্ভিস পাওয়া যায়নি।',
  'Show all services': 'সব সার্ভিস দেখুন',

  // /book Pathao-style Live Map & Booking Drawer
  'Find & Book Nearby Pro': 'কাছের প্রোভাইডার খুঁজুন ও বুক করুন',
  'Tap a location or area to see available technicians around you.':
    'আপনার এলাকার নাম বা লোকেশন বাছুন, কাছের প্রোভাইডার সাথে সাথেই দেখতে পাবেন।',
  'Use My Location': 'আমার লোকেশন',
  'Locating...': 'লোকেশন খোঁজা হচ্ছে...',
  'Location permission denied. Pick a Dhaka area chip instead.':
    'লোকেশন অনুমতি মেলেনি। নিচ থেকে ঢাকার যেকোনো এলাকা বেছে নিন।',
  'All services': 'সব সার্ভিস',
  'Nearby Technicians': 'কাছের টেকনিশিয়ান',
  Online: 'অনলাইন',
  Verified: 'যাচাইকৃত',
  'km away': 'কিমি দূরে',
  jobs: 'টি কাজ',
  'New pro': 'নতুন প্রো',
  'Select & Book': 'নির্বাচন করুন',
  'No providers matched this filter. Try clearing the service or area filter.':
    'এই ফিল্টারে কোনো প্রোভাইডার পাওয়া যায়নি। অন্য এলাকা বা সার্ভিস চেষ্টা করুন।',
  'Clear filters': 'ফিল্টার মুছুন',
  'Confirm Booking': 'বুকিং নিশ্চিত করুন',
  Service: 'সার্ভিস',
  Date: 'তারিখ',
  Time: 'সময়',
  'Service address': 'সার্ভিসের ঠিকানা',
  'Enter house, road, flat or landmark': 'বাড়ি, রোড, ফ্ল্যাট বা কাছের পরিচিত স্থান লিখুন',
  'Contact phone': 'মোবাইল নম্বর',
  'Notes (optional)': 'সমস্যার বিবরণ (ঐচ্ছিক)',
  'Describe the issue briefly...': 'সমস্যা সম্পর্কে সংক্ষেপে লিখুন...',
  'Estimated price': 'সম্ভাব্য মূল্য',
  'Book any date or time — no slot restrictions.':
    'যেকোনো তারিখ ও সময়ে বুক করুন — কোনো সময়-সীমা নেই।',
  'Confirm & Request Pro': 'বুকিং নিশ্চিত করুন',
  'Sending request...': 'অনুরোধ পাঠানো হচ্ছে...',
  'Sign in to Confirm': 'বুক করতে সাইন ইন করুন',
  Save: 'সংরক্ষণ করুন',
  Saved: 'সংরক্ষিত',
  Close: 'বন্ধ করুন',

  // Customer Dashboard & Bookings
  'Customer Dashboard': 'গ্রাহক ড্যাশবোর্ড',
  'Manage your home service requests and re-book trusted pros.':
    'আপনার সব সার্ভিস বুকিং দেখুন এবং পছন্দের প্রোভাইডার আবার বুক করুন।',
  '+ Book New Service': '+ নতুন সার্ভিস বুক করুন',
  'Total Bookings': 'মোট বুকিং',
  'Active Now': 'চলমান',
  'Completed Jobs': 'সম্পন্ন কাজ',
  'Saved Pros': 'পছন্দের প্রো',
  'Active Booking': 'চলমান বুকিং',
  'No active bookings right now.': 'এই মুহূর্তে কোনো চলমান বুকিং নেই।',
  'Book a pro in 2 taps using the live map.': 'লাইভ ম্যাপ থেকে মাত্র ২ ট্যাপে প্রো বুক করুন।',
  'View all bookings': 'সব বুকিং দেখুন',
  'My Bookings': 'আমার বুকিংসমূহ',
  'Track booking status or cancel pending requests.':
    'বুকিংয়ের অগ্রগতি দেখুন বা অপেক্ষমাণ অনুরোধ বাতিল করুন।',
  Active: 'চলমান',
  Completed: 'সম্পন্ন',
  'Booking created! Waiting for provider confirmation.':
    'বুকিং সম্পন্ন হয়েছে! প্রোভাইডারের সম্মতির অপেক্ষায় আছে।',
  'Cancel Booking': 'বুকিং বাতিল করুন',
  'Cancelling...': 'বাতিল হচ্ছে...',
  'Re-book': 'আবার বুক করুন',
  'No bookings in this view yet.': 'এই তালিকায় এখনো কোনো বুকিং নেই।',

  // Status Stepper
  Pending: 'অপেক্ষমাণ',
  Confirmed: 'নিশ্চিত',
  'On the way': 'রওনা দিয়েছে',
  Declined: 'প্রত্যাখ্যাত',
  Cancelled: 'বাতিল',

  // Auth & Legacy Dashboards
  'Sign in to LocalFix': 'LocalFix-এ সাইন ইন করুন',
  'Access your customer bookings, provider jobs, or admin tools.':
    'আপনার বুকিং, কাজ বা অ্যাডমিন প্যানেল দেখুন।',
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
  'Account created! Redirecting...': 'অ্যাকাউন্ট তৈরি হয়েছে! ড্যাশবোর্ডে নেওয়া হচ্ছে...',
  'Phase 1 Connected': 'ফেজ ১ সংযুক্ত',
  'Connected to Supabase PostgreSQL via Next.js App Router + stateless signed cookie auth.':
    'Next.js App Router ও নিরাপদ সেশন কুকির মাধ্যমে Supabase PostgreSQL-এর সাথে সংযুক্ত।',
  'Provider Dashboard': 'প্রোভাইডার ড্যাশবোর্ড',
  'Admin Overview': 'অ্যাডমিন ওভারভিউ',
  'Signed in as': 'লগইন করেছেন',
  Role: 'ভূমিকা',
  'Online Status': 'অনলাইন অবস্থা',
  Offline: 'অফলাইন',
  Rejected: 'বাতিল',
  'Active Services': 'সক্রিয় সেবা',
  'Active Users': 'সক্রিয় ব্যবহারকারী',
  'Pending Pros': 'অপেক্ষমাণ প্রো',

  // Phase 3: Provider Experience, Booking Detail, Live Tracking, Chat, Notifications
  Notifications: 'নোটিফিকেশন',
  'Mark all read': 'সব পঠিত করুন',
  'Loading...': 'লোড হচ্ছে...',
  'No notifications yet.': 'এখনো কোনো নোটিফিকেশন নেই।',
  'Online — Receiving Jobs': 'অনলাইন আছেন — কাজ পাচ্ছেন',
  'Offline — Tap to Go Online': 'অফলাইন আছেন — চালু করুন',
  'Nearby customers can see you and send instant booking requests.':
    'কাছের গ্রাহকরা এখন আপনাকে দেখছেন এবং সরাসরি বুকিং পাঠাতে পারবেন।',
  'Turn on Online mode to share live GPS and receive nearby jobs.':
    'লাইভ লোকেশন শেয়ার করে কাছাকাছি কাজ পেতে অনলাইন চালু করুন।',
  'Turn On Online & GPS': 'অনলাইন ও জিপিএস চালু করুন',
  'Go Offline': 'অফলাইন যান',
  'Update GPS': 'জিপিএস আপডেট',
  'GPS location updated!': 'জিপিএস লোকেশন আপডেট হয়েছে!',
  'New requests': 'নতুন অনুরোধ',
  Done: 'সম্পন্ন',
  Earned: 'আয়',
  'Incoming Job Requests': 'নতুন কাজের অনুরোধ',
  'No incoming requests right now.': 'এই মুহূর্তে কোনো নতুন অনুরোধ নেই।',
  'Active Jobs': 'চলমান কাজ',
  'No active jobs right now.': 'এই মুহূর্তে কোনো চলমান কাজ নেই।',
  'All bookings': 'সব বুকিং',
  Accept: 'গ্রহণ করুন',
  Decline: 'বাতিল',
  'Mark Done': 'কাজ শেষ',
  Call: 'কল',
  Chat: 'চ্যাট',
  Map: 'ম্যাপ',
  Incoming: 'নতুন',
  'Accept incoming requests and update active jobs with one tap.':
    'এক ট্যাপে নতুন কাজ গ্রহণ করুন এবং কাজের অগ্রগতি আপডেট করুন।',
  'No jobs in this filter yet.': 'এই তালিকায় কোনো কাজ নেই।',
  'More details': 'বিস্তারিত',
  Details: 'বিস্তারিত',
  'Add services you offer and set clear BDT rates for customers.':
    'আপনি যে সেবাগুলো দেন তা যোগ করুন এবং স্পষ্ট মূল্য নির্ধারণ করুন।',
  'Add / Update Service': 'সেবা যোগ / আপডেট করুন',
  'Your rate (৳)': 'আপনার রেট (৳)',
  'Save Service': 'সেবা সংরক্ষণ করুন',
  'Service rate saved!': 'সেবার রেট সংরক্ষিত হয়েছে!',
  'Service removed.': 'সেবাটি মুছে ফেলা হয়েছে।',
  'No services added yet. Pick one above to start getting booked!':
    'এখনো কোনো সেবা যোগ করা হয়নি। বুকিং পেতে উপরের তালিকা থেকে যোগ করুন!',
  'Platform rate': 'প্ল্যাটফর্ম রেট',
  'Edit price': 'মূল্য বদলান',
  Remove: 'মুছুন',
  'Live Map & Tracking': 'লাইভ ম্যাপ ও ট্র্যাকিং',
  'km apart': 'কিমি দূরে',
  'Details & Support': 'বিস্তারিত ও সাপোর্ট',
  'Payment Summary': 'পেমেন্ট তথ্য',
  Paid: 'পরিশোধিত',
  Unpaid: 'বকেয়া',
  Refunded: 'ফেরত',
  'Rate Service Provider': 'প্রোভাইডারকে রেটিং দিন',
  'Share how the service went...': 'কাজটি কেমন হয়েছে লিখুন...',
  'Submit Review': 'রিভিউ জমা দিন',
  'Update Review': 'রিভিউ আপডেট করুন',
  'Saving...': 'সংরক্ষণ হচ্ছে...',
  'Review saved! Thank you for your feedback.': 'রিভিউ সংরক্ষিত হয়েছে! আপনার মতামতের জন্য ধন্যবাদ।',
  'Report Issue / Dispute': 'সমস্যা / অভিযোগ জানান',
  'Short issue subject': 'সমস্যার বিষয়',
  'Describe the problem...': 'বিস্তারিত লিখুন...',
  'Submit Report': 'অভিযোগ জমা দিন',
  'Submitting...': 'জমা হচ্ছে...',
  'Your report was submitted. Admin will review it shortly.':
    'আপনার অভিযোগ জমা হয়েছে। অ্যাডমিন দ্রুত ব্যবস্থা নেবেন।',
  'Booking Inbox': 'বুকিং ইনবক্স',
  'Phone shown after accept': 'গ্রহণের পর ফোন নম্বর দেখাবে',
  'No messages yet. Say hello or share arrival instructions!':
    'এখনো কোনো বার্তা নেই। হ্যালো লিখুন বা নির্দেশনা পাঠান!',
  You: 'আপনি',
  'Type a message...': 'বার্তা লিখুন...',
  Send: 'পাঠান',
};

export function translate(key: string, lang: Lang): string {
  if (lang !== 'bn') {
    return key;
  }
  return DICTIONARY[key] ?? key;
}
