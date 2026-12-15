export type UserRole = 'customer' | 'provider' | 'admin';
export type UserStatus = 'active' | 'blocked';
export type VerificationStatus = 'pending' | 'verified' | 'rejected';
export type BookingStatus =
  | 'pending'
  | 'confirmed'
  | 'rejected'
  | 'in_progress'
  | 'completed'
  | 'cancelled';
export type PaymentStatus = 'unpaid' | 'paid' | 'refunded';
export type ComplaintStatus = 'open' | 'investigating' | 'resolved';

export interface UserRow {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  avatar_url?: string | null;
  password: string;
  role: UserRole;
  status: UserStatus;
  last_login_at: string | null;
  created_at: string;
}

export interface CustomerProfileRow {
  id: number;
  user_id: number;
  address: string | null;
  city: string | null;
  latitude: string | null;
  longitude: string | null;
  created_at: string;
}

export interface ProviderProfileRow {
  id: number;
  user_id: number;
  bio: string | null;
  experience_years: number;
  service_area: string | null;
  address: string | null;
  city: string | null;
  latitude: string | null;
  longitude: string | null;
  is_online: boolean;
  current_lat: number | null;
  current_lng: number | null;
  location_updated_at: string | null;
  id_number: string | null;
  nid_number?: string | null;
  nid_document_url?: string | null;
  certificate_title?: string | null;
  certificate_url?: string | null;
  portfolio_summary?: string | null;
  nid_verified?: boolean;
  certificate_verified?: boolean;
  trade_test_passed?: boolean;
  verification_notes?: string | null;
  verification_status: VerificationStatus;
  rejection_reason: string | null;
  verified_at: string | null;
  verified_by: number | null;
  created_at: string;
}

export interface ServiceCategoryRow {
  id: number;
  name: string;
  icon: string;
  description: string | null;
  sort_order: number;
}

export interface ServiceRow {
  id: number;
  category_id: number;
  name: string;
  description: string | null;
  base_price: string;
  duration_minutes: number;
  status: 'active' | 'inactive';
  created_at: string;
}

export interface ProviderServiceRow {
  provider_id: number;
  service_id: number;
  price: string;
  created_at: string;
}

export interface ProviderServiceAreaRow {
  provider_id: number;
  area_name: string;
  latitude: string;
  longitude: string;
  created_at: string;
}

export interface FavoriteProviderRow {
  customer_id: number;
  provider_id: number;
  created_at: string;
}

export interface BookingRow {
  id: number;
  customer_id: number;
  provider_id: number;
  service_id: number;
  booking_date: string;
  booking_time: string;
  address: string;
  latitude: string | null;
  longitude: string | null;
  problem_description: string | null;
  problem_photo_url?: string | null;
  is_urgent?: boolean;
  estimated_price: string;
  status: BookingStatus;
  payment_status: PaymentStatus;
  provider_note: string | null;
  cancel_reason: string | null;
  start_otp?: string | null;
  otp_verified_at?: string | null;
  accepted_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  created_at: string;
}

export interface PaymentRow {
  id: number;
  booking_id: number;
  invoice_no: string | null;
  method: string | null;
  amount: string;
  status: string;
  transaction_ref: string | null;
  refund_ref: string | null;
  created_at: string;
}

export interface ReviewRow {
  id: number;
  booking_id: number;
  customer_id: number;
  provider_id: number;
  rating: number;
  comment: string | null;
  created_at: string;
}

export interface ComplaintRow {
  id: number;
  user_id: number;
  booking_id: number | null;
  subject: string;
  message: string;
  status: ComplaintStatus;
  admin_response: string | null;
  handled_by: number | null;
  resolved_at: string | null;
  created_at: string;
}

export interface NotificationRow {
  id: number;
  user_id: number;
  title: string;
  message: string | null;
  link: string | null;
  kind: string;
  is_read: number;
  created_at: string;
}

export interface BookingMessageRow {
  id: number;
  booking_id: number;
  sender_id: number;
  message: string;
  created_at: string;
}

export interface SessionUser {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  avatarUrl?: string | null;
}
