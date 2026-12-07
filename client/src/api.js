export async function api(path, options = {}) {
  const token = localStorage.getItem('kc_token');
  const headers = { ...(options.headers || {}) };
  if (options.body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(path, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && token) {
    localStorage.removeItem('kc_token');
    window.dispatchEvent(new Event('kc-unauthorized'));
  }
  if (!response.ok) {
    const error = new Error(data.error || 'Request fail ho gayi');
    error.status = response.status;
    throw error;
  }
  return data;
}

export const CITIES = ['Delhi', 'Noida', 'Gurugram', 'Mumbai', 'Pune', 'Jaipur', 'Lucknow', 'Bengaluru', 'Hyderabad', 'Kolkata', 'Ahmedabad', 'Chandigarh'];

export function rupee(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(amount) || 0);
}

export function when(value) {
  if (!value) return '';
  const date = new Date(String(value).replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

export const STATUS_LABEL = {
  pending: 'Request gayi',
  accepted: 'Accept ho gayi',
  on_the_way: 'Karigar raaste mein',
  in_progress: 'Kaam chal raha hai',
  completed: 'Complete',
  cancelled: 'Cancel',
};

export function paymentLabel(booking) {
  if (booking.paymentStatus === 'refunded') return 'Demo refund';
  if (booking.paymentMethod === 'online' && booking.paymentStatus === 'paid') return 'Online paid';
  if (booking.paymentMethod === 'online') return 'Online payment pending';
  if (booking.paymentStatus === 'paid') return 'Cash collect ho gaya';
  return 'Cash on service';
}

export function homeFor(user) {
  if (!user) return '/';
  if (user.role === 'karigar') return '/karigar';
  if (user.role === 'admin') return '/admin';
  return '/';
}
