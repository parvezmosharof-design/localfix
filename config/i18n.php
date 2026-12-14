<?php
/**
 * Lightweight bilingual (English / Bangla) & Dark/Light theme helpers.
 * Language and theme cookies mirror client-side localStorage for flicker-free SSR.
 */

function lf_lang(): string {
    $cookie = strtolower((string)($_COOKIE['lf_lang'] ?? 'en'));
    return $cookie === 'bn' ? 'bn' : 'en';
}

function lf_theme(): string {
    $cookie = strtolower((string)($_COOKIE['lf_theme'] ?? 'light'));
    return $cookie === 'dark' ? 'dark' : 'light';
}

/**
 * Shared EN -> BN translation dictionary used by both PHP templates and JS instant switcher.
 *
 * @return array<string, string>
 */
function lf_dictionary(): array {
    static $dict = [
        // Navbar & bottom nav
        'Home' => 'হোম',
        'Jobs' => 'কাজ',
        'Find Pro' => 'খুঁজুন',
        'Profile' => 'প্রোফাইল',
        'More' => 'আরও',
        'Services' => 'সার্ভিস',
        'Providers' => 'প্রোভাইডার',
        'How it works' => 'কিভাবে কাজ করে',
        'Dashboard' => 'ড্যাশবোর্ড',
        'My Bookings' => 'আমার বুকিং',
        'Bookings' => 'বুকিং',
        'My Services' => 'সার্ভিস',
        'Overview' => 'ওভারভিউ',
        'Manage' => 'পরিচালনা',
        'Sign in' => 'সাইন ইন',
        'Create account' => 'অ্যাকাউন্ট খুলুন',
        'Sign out' => 'সাইন আউট',
        'My profile' => 'আমার প্রোফাইল',
        'Browse pros' => 'প্রোভাইডার খুঁজুন',
        'Payments' => 'পেমেন্ট',
        'Services & pricing' => 'সেবা ও মূল্য',
        'Notifications' => 'নোটিফিকেশন',
        'Support & complaints' => 'সাপোর্ট ও অভিযোগ',
        'Mark all read' => 'সব পঠিত করুন',
        'View all notifications →' => 'সব নোটিফিকেশন দেখুন →',

        // Hero & Steps
        'Live' => 'লাইভ',
        'Verified pros across Dhaka' => 'ঢাকা জুড়ে যাচাইকৃত প্রোভাইডার',
        'Book a trusted home service pro in 3 simple steps.' => '৩টি সহজ ধাপে বিশ্বস্ত হোম সার্ভিস প্রোভাইডার বুক করুন।',
        'Search electricians, plumbers, AC technicians and cleaners with clear upfront pricing.' => 'স্পষ্ট নির্ধারিত মূল্যে ইলেকট্রিশিয়ান, প্লাম্বার, এসি টেকনিশিয়ান ও ক্লিনার খুঁজুন।',
        'Search' => 'খুঁজুন',
        'What do you need fixed? e.g. AC servicing, drain, wiring' => 'কী কাজ প্রয়োজন? যেমন: এসি সার্ভিসিং, ড্রেন, ওয়্যারিং',
        'Popular:' => 'জনপ্রিয়:',
        'From problem to fixed in 3 steps' => 'সমস্যা থেকে সমাধানে মাত্র ৩ ধাপ',
        'Simple, transparent booking without hidden charges.' => 'কোনো গোপন চার্জ ছাড়াই সহজ ও স্বচ্ছ বুকিং।',
        'Pick a verified pro' => 'যাচাইকৃত প্রোভাইডার বাছুন',
        'Book & pay after' => 'বুক করুন ও কাজ শেষে পেমেন্ট দিন',
        'Browse verified pros' => 'যাচাইকৃত প্রোভাইডার দেখুন',
        'Sign up free' => 'বিনামূল্যে সাইন আপ করুন',
        'Verified pros' => 'যাচাইকৃত প্রো',
        'Active services' => 'সক্রিয় সেবা',
        'Jobs completed' => 'সম্পন্ন কাজ',
        'Avg rating' => 'গড় রেটিং',
        'Browse by category' => 'ক্যাটাগরি অনুযায়ী দেখুন',
        'All services →' => 'সব সেবা →',
        'Popular services' => 'জনপ্রিয় সেবাসমূহ',
        'See all →' => 'সব দেখুন →',
        'Top verified pros' => 'সেরা যাচাইকৃত প্রোভাইডার',
        'All pros →' => 'সব প্রো →',
        'Quick answers' => 'সাধারণ প্রশ্নোত্তর',
        'Ready to book a pro or offer your services?' => 'প্রো বুক করতে বা সেবা দিতে প্রস্তুত?',
        'Browse services' => 'সেবা দেখুন',

        // Map & discovery (Pathao-style)
        'Find nearby providers on the map' => 'ম্যাপে কাছাকাছি প্রোভাইডার খুঁজুন',
        'Use My Location' => 'আমার লোকেশন ব্যবহার করুন',
        'Locate Me' => 'আমার লোকেশন',
        'Detecting your location...' => 'আপনার লোকেশন খোঁজা হচ্ছে...',
        'Select & Request' => 'নির্বাচন করে বুক করুন',
        'Book now' => 'বুক করুন',
        'View profile' => 'প্রোফাইল দেখুন',
        'Filters' => 'ফিল্টার',
        'Near me' => 'আমার কাছে',
        'Reset' => 'রিসেট',
        'All areas' => 'সব এলাকা',
        'All categories' => 'সব ক্যাটাগরি',
        'Online now' => 'এখন অনলাইন',
        'Online' => 'অনলাইন',
        'Offline' => 'অফলাইন',
        'km away' => 'কিমি দূরে',
        'Custom quote' => 'আলোচনা সাপেক্ষ',
        'Send booking request' => 'বুকিং অনুরোধ পাঠান',
        'Confirm your booking' => 'বুকিং নিশ্চিত করুন',
        'Confirm Booking' => 'বুকিং নিশ্চিত করুন',
        'Service' => 'সেবা',
        'Date' => 'তারিখ',
        'Time' => 'সময়',
        'Service address & pin' => 'ঠিকানা ও ম্যাপ পিন',
        'Contact number' => 'যোগাযোগের নম্বর',
        'Short note (optional)' => 'সংক্ষিপ্ত নোট (ঐচ্ছিক)',
        'Fill address from pin' => 'পিন থেকে ঠিকানা পূরণ করুন',
        'Pick another pro' => 'অন্য প্রো বাছুন',
        'Search services... e.g. AC servicing, drain, rewiring' => 'সেবা খুঁজুন... যেমন: এসি সার্ভিসিং, ড্রেন, ওয়্যারিং',
        'Search by pro name, skill or area...' => 'প্রো নাম, দক্ষতা বা এলাকা লিখুন...',

        // Statuses & Stepper
        'Waiting for provider' => 'প্রোভাইডারের অপেক্ষায়',
        'Confirmed / Accepted' => 'গৃহীত / নিশ্চিত',
        'On the way / In progress' => 'পথে আছেন / কাজ চলছে',
        'Completed' => 'সম্পন্ন',
        'Declined' => 'প্রত্যাখ্যাত',
        'Cancelled' => 'বাতিল',
        'Disputed' => 'অভিযোগ চলমান',
        'Pending' => 'অপেক্ষমাণ',
        'Confirmed' => 'নিশ্চিত',
        'On the way' => 'রওনা দিয়েছি',
        'Paid' => 'পরিশোধিত',
        'Unpaid' => 'বকেয়া',
        'Refunded' => 'ফেরত দেওয়া হয়েছে',
        'Booking progress' => 'বুকিংয়ের অগ্রগতি',

        // Provider Pathao-Rider / bKash style & Dashboards
        'You are Online — Receiving jobs' => 'অনলাইন আছেন — কাজ পাচ্ছেন',
        'You are Offline — Tap to go Online' => 'অফলাইন — চালু করুন',
        'GPS active — visible to nearby customers' => 'লোকেশন চালু আছে — কাছের গ্রাহকরা আপনাকে দেখছেন',
        'Tap below to turn on GPS and get nearby jobs' => 'কাছাকাছি কাজ পেতে নিচে ট্যাপ করে লোকেশন চালু করুন',
        'Turn On Online & GPS' => 'অনলাইন ও লোকেশন চালু করুন',
        'Update GPS Location' => 'লোকেশন আপডেট করুন',
        'Go Offline' => 'অফলাইন যান',
        'Go Online / Share Location' => 'অনলাইন হন / লোকেশন চালু করুন',
        'Share Live Location' => 'লাইভ লোকেশন শেয়ার করুন',
        'Incoming Job Requests' => 'নতুন কাজের অনুরোধ',
        'Incoming requests' => 'নতুন কাজের অনুরোধ',
        'Active Jobs' => 'চলমান কাজ',
        'Accept' => 'গ্রহণ করুন',
        'Decline' => 'বাতিল',
        'Start work' => 'রওনা দিয়েছি',
        'Mark Done' => 'কাজ শেষ',
        'Mark completed' => 'কাজ শেষ',
        'Call' => 'কল করুন',
        'Chat' => 'চ্যাট',
        'Map' => 'ম্যাপ',
        'More details' => 'বিস্তারিত দেখুন',
        'Hide details' => 'বিস্তারিত লুকান',
        'Add service' => 'নতুন সেবা যোগ করুন',
        'Save service' => 'সেবা সংরক্ষণ করুন',
        'Your services' => 'আপনার সেবাসমূহ',
        'Remove' => 'মুছুন',
        'Update' => 'আপডেট',
        'Details' => 'বিস্তারিত',
        'Pay' => 'পেমেন্ট',
        'All' => 'সব',
        'New' => 'নতুন',
        'Active' => 'চলমান',
        'Done' => 'সম্পন্ন',
        'Booking Inbox' => 'বুকিং ইনবক্স',
        'Live Map & Tracking' => 'লাইভ ম্যাপ ও ট্র্যাকিং',
        'Customer' => 'গ্রাহক',
        'Provider' => 'প্রোভাইডার',
        'Send' => 'পাঠান',
        'Type a message...' => 'বার্তা লিখুন...',
        'Overview tab' => 'সংক্ষিপ্ত তথ্য',
        'Details & Support' => 'বিস্তারিত ও সাপোর্ট',
        '+ Book a service' => '+ নতুন সার্ভিস বুক করুন',
        'Next appointment' => 'পরবর্তী অ্যাপয়েন্টমেন্ট',
        'All bookings →' => 'সব বুকিং →',
        'View booking' => 'বুকিং দেখুন',
        'Pay now' => 'এখন পেমেন্ট করুন',
        'Recent bookings' => 'সাম্প্রতিক বুকিং',
        'Total bookings' => 'মোট বুকিং',
        'Active now' => 'চলমান',
        'Total spent' => 'মোট খরচ',
        'Here is what needs your attention today.' => 'আজকের কাজের তালিকা এখানে দেখুন।',
        'New requests' => 'নতুন অনুরোধ',
        'In progress' => 'চলমান',
        'Earned' => 'আয়',
        "Today's schedule" => 'আজকের কাজ',
        'All bookings' => 'সব বুকিং',
        'My services' => 'আমার সেবা',
        'Admin overview' => 'অ্যাডমিন ওভারভিউ',
        'Latest bookings' => 'সর্বশেষ বুকিং',
        'Gross revenue' => 'মোট আয়',
        'Users' => 'ব্যবহারকারী',
    ];
    return $dict;
}

function lf_t(string $en, ?string $bn = null): string {
    if (lf_lang() !== 'bn') {
        return $en;
    }
    if ($bn !== null && $bn !== '') {
        return $bn;
    }
    $dict = lf_dictionary();
    return $dict[$en] ?? $en;
}
