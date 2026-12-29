import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { useAuth, type AppRole, type UserProfile } from './components/AuthGate'
import { supabase } from './lib/supabase'
import './app.css'

type Page = 'Overview' | 'Find workers' | 'My bookings' | 'My jobs' | 'Earnings & welfare' | 'Workforce' | 'Customers' | 'Allocation desk' | 'Demand insights' | 'Payments'
type Worker = { profile_id: string; display_name: string; service_categories: string[]; skills: string[]; experience_years: number; hourly_rate: number; availability: string; service_area: string; service_latitude?: number | null; service_longitude?: number | null; bio: string; verified: boolean; rating: number; jobs_completed: number }
type Booking = { id: string; customer_id: string; worker_id: string | null; preferred_worker_id: string | null; service_category: string; service_title: string; description: string; scheduled_date: string; scheduled_time: string; address: string; amount: number; status: 'requested' | 'emergency' | 'assigned' | 'accepted' | 'in_progress' | 'completed' | 'cancelled'; priority: boolean; created_at: string }
type Payment = { id: string; booking_id: string; customer_id: string; worker_id: string; gross_amount: number; worker_share: number; welfare_share: number; operations_share: number; payment_status: string; created_at: string }
type Welfare = { id: string; worker_id: string; booking_id: string; contribution_amount: number; created_at: string }

const services = [
  { name: 'Electrical', detail: 'Wiring, repairs & fittings', icon: 'ϟ', tint: 'mint' },
  { name: 'Plumbing', detail: 'Leaks, taps & pipe work', icon: '◉', tint: 'blue' },
  { name: 'Cleaning', detail: 'Home & deep cleaning', icon: '✳', tint: 'peach' },
  { name: 'Carpentry', detail: 'Furniture & woodwork', icon: '⌁', tint: 'lilac' },
  { name: 'Repairs', detail: 'Appliances & maintenance', icon: '⌘', tint: 'yellow' },
  { name: 'Care', detail: 'Trusted personal care', icon: '♡', tint: 'rose' },
]
const navigation: Record<AppRole, { label: Page; icon: string }[]> = {
  customer: [{ label: 'Overview', icon: '⌂' }, { label: 'Find workers', icon: '⌕' }, { label: 'My bookings', icon: '▤' }],
  worker: [{ label: 'Overview', icon: '⌂' }, { label: 'My jobs', icon: '▣' }, { label: 'Earnings & welfare', icon: '↗' }],
  admin: [{ label: 'Overview', icon: '⌂' }, { label: 'Workforce', icon: '♙' }, { label: 'Customers', icon: '♧' }, { label: 'Allocation desk', icon: '⇄' }, { label: 'Demand insights', icon: '⌁' }, { label: 'Payments', icon: '₹' }],
}
const money = (value: number) => '₹' + Math.round(Number(value || 0)).toLocaleString('en-IN')
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() || '').join('') || 'CC'
const dateLabel = (value: string) => value ? new Date(value + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Date not set'
const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }
const statusLabel = (status: Booking['status']) => ({ requested: 'Awaiting assignment', emergency: 'Emergency request', assigned: 'Assigned', accepted: 'Accepted', in_progress: 'In progress', completed: 'Completed', cancelled: 'Cancelled' }[status])
const statusClass = (status: Booking['status']) => status === 'completed' ? 'success' : status === 'emergency' ? 'danger' : status === 'cancelled' ? 'muted' : status === 'in_progress' ? 'info' : 'pending'
const roleName = (role: AppRole) => role === 'customer' ? 'Customer' : role === 'worker' ? 'Cooperative worker' : 'Cooperative admin'
const distanceBetweenKm = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const radians = (degrees: number) => degrees * Math.PI / 180
  const dLat = radians(lat2 - lat1)
  const dLon = radians(lon2 - lon1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}
const getCurrentCoordinates = () => new Promise<{ latitude: number; longitude: number }>((resolve, reject) => {
  if (!navigator.geolocation) { reject(new Error('Location is not available in this browser.')); return }
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
    (error) => reject(new Error(error.code === 1 ? 'Location permission was denied. Allow location access in your browser and try again.' : error.code === 2 ? 'Your location could not be detected. Please try again.' : 'Location request timed out. Please try again.')),
    { enableHighAccuracy: false, timeout: 12000, maximumAge: 300000 }
  )
})

export default function App() {
  const { session, profile, activeRole, setActiveRole, refreshProfile, signOut } = useAuth()
  const role = activeRole
  const email = session.user.email || profile.email
  const displayName = profile.full_name || String(session.user.user_metadata?.full_name || session.user.user_metadata?.name || email.split('@')[0] || 'Member')
  const avatar = profile.avatar_url || String(session.user.user_metadata?.avatar_url || session.user.user_metadata?.picture || '')
  const [page, setPage] = useState<Page>('Overview')
  const [bookings, setBookings] = useState<Booking[]>([])
  const [workers, setWorkers] = useState<Worker[]>([])
  const [members, setMembers] = useState<UserProfile[]>([])
  const [payments, setPayments] = useState<Payment[]>([])
  const [welfare, setWelfare] = useState<Welfare[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [dbError, setDbError] = useState('')
  const [toast, setToast] = useState('')
  const [profileOpen, setProfileOpen] = useState(false)
  const [bookingOpen, setBookingOpen] = useState(false)
  const [bookingWorker, setBookingWorker] = useState<Worker | null>(null)
  const [bookingCategory, setBookingCategory] = useState('Electrical')
  const [bookingPriority, setBookingPriority] = useState(false)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All services')
  const [customerLocation, setCustomerLocation] = useState<{ latitude: number; longitude: number } | null>(null)
  const [customerLocationLoading, setCustomerLocationLoading] = useState(false)
  const [customerLocationError, setCustomerLocationError] = useState('')
  const [workforceSearch, setWorkforceSearch] = useState('')
  const [assignments, setAssignments] = useState<Record<string, string>>({})
  const [period, setPeriod] = useState<'week' | 'month'>('week')
  const [showSplit, setShowSplit] = useState(true)
  const [sosActive, setSosActive] = useState(false)
  const [sosText, setSosText] = useState('No demo signal sent')

  const refreshData = useCallback(async () => {
    setLoading(true)
    setDbError('')
    const [bookingResult, workerResult, paymentResult, welfareResult, memberResult] = await Promise.all([
      supabase.from('bookings').select('*').order('created_at', { ascending: false }),
      supabase.from('worker_profiles').select('*').order('display_name', { ascending: true }),
      supabase.from('payments').select('*').order('created_at', { ascending: false }),
      supabase.from('welfare_records').select('*').order('created_at', { ascending: false }),
      role === 'admin' ? supabase.from('profiles').select('id,email,full_name,role,phone,address,avatar_url').order('created_at', { ascending: false }) : Promise.resolve({data:[],error:null}),
    ])
    const error = bookingResult.error || workerResult.error || paymentResult.error || welfareResult.error || memberResult.error
    if (error) setDbError(error.message)
    setBookings((bookingResult.data || []) as Booking[])
    setWorkers((workerResult.data || []) as Worker[])
    setPayments((paymentResult.data || []) as Payment[])
    setWelfare((welfareResult.data || []) as Welfare[])
    setMembers((memberResult.data || []) as UserProfile[])
    setLoading(false)
  }, [role])

  useEffect(() => { void refreshData() }, [refreshData, profile.id, role])
  useEffect(() => {
    if (!navigation[role].some((item) => item.label === page)) setPage('Overview')
  }, [role, page])

  const verifiedWorkers = useMemo(() => workers.filter((worker) => worker.verified), [workers])
  const visibleWorkers = useMemo(() => {
    const filtered = verifiedWorkers.filter((worker) => {
      const categoryMatch = category === 'All services' || worker.service_categories.includes(category)
      const haystack = (worker.display_name + ' ' + worker.service_categories.join(' ') + ' ' + worker.skills.join(' ')).toLowerCase()
      return categoryMatch && haystack.includes(search.toLowerCase())
    })
    if (!customerLocation) return filtered
    return [...filtered].sort((a, b) => {
      const distanceA = a.service_latitude == null || a.service_longitude == null ? Number.POSITIVE_INFINITY : distanceBetweenKm(customerLocation.latitude, customerLocation.longitude, a.service_latitude, a.service_longitude)
      const distanceB = b.service_latitude == null || b.service_longitude == null ? Number.POSITIVE_INFINITY : distanceBetweenKm(customerLocation.latitude, customerLocation.longitude, b.service_latitude, b.service_longitude)
      return distanceA - distanceB
    })
  }, [verifiedWorkers, category, search, customerLocation])
  const requestCustomerLocation = async () => {
    setCustomerLocationLoading(true)
    setCustomerLocationError('')
    try { setCustomerLocation(await getCurrentCoordinates()) }
    catch (error) { setCustomerLocationError(error instanceof Error ? error.message : 'Could not access your location.') }
    finally { setCustomerLocationLoading(false) }
  }
  const pendingBookings = bookings.filter((booking) => ['requested', 'emergency', 'assigned'].includes(booking.status))
  const workerJobs = bookings.filter((booking) => booking.worker_id === profile.id && ['assigned', 'accepted', 'in_progress', 'completed'].includes(booking.status))
  const myPayments = payments.filter((payment) => payment.worker_id === profile.id)
  const myWelfare = welfare.filter((row) => row.worker_id === profile.id)

  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(''), 4000) }
  const openBooking = (worker: Worker | null, service = 'Electrical') => {
    setBookingWorker(worker)
    setBookingCategory(service)
    setBookingPriority(false)
    setBookingOpen(true)
  }

  const createBooking = async (draft: { category: string; title: string; description: string; date: string; time: string; address: string; amount: number; priority: boolean }) => {
    setBusy(true)
    const { error } = await supabase.from('bookings').insert({
      customer_id: profile.id,
      worker_id: null,
      preferred_worker_id: bookingWorker?.profile_id || null,
      service_category: draft.category,
      service_title: draft.title,
      description: draft.description,
      scheduled_date: draft.date,
      scheduled_time: draft.time,
      address: draft.address,
      amount: draft.amount,
      status: draft.priority ? 'emergency' : 'requested',
      priority: draft.priority,
    })
    setBusy(false)
    if (error) { notify('Booking could not be saved: ' + error.message); return }
    setBookingOpen(false)
    setBookingWorker(null)
    setBookingPriority(false)
    setPage('My bookings')
    notify(draft.priority ? 'Priority request saved for cooperative review.' : 'Your booking has been saved.')
    await refreshData()
  }

  const updateJob = async (booking: Booking, nextStatus: 'accepted' | 'in_progress' | 'completed') => {
    setBusy(true)
    const { error } = await supabase.rpc('worker_update_booking_status', { p_booking_id: booking.id, p_status: nextStatus })
    setBusy(false)
    if (error) notify('Job update failed: ' + error.message)
    else { notify('Job status changed to ' + statusLabel(nextStatus) + '.'); await refreshData() }
  }

  const assignJob = async (bookingId: string, workerId: string) => {
    if (!workerId) { notify('Choose a verified worker first.'); return }
    setBusy(true)
    const { error } = await supabase.rpc('admin_assign_booking', { p_booking_id: bookingId, p_worker_id: workerId })
    setBusy(false)
    if (error) notify('Assignment failed: ' + error.message)
    else { notify('Worker assigned. The job is now visible in their workspace.'); await refreshData() }
  }

  const cancelBooking = async (bookingId: string) => {
    setBusy(true)
    const { error } = await supabase.rpc('customer_cancel_booking', { p_booking_id: bookingId })
    setBusy(false)
    if (error) notify('Cancellation failed: ' + error.message)
    else { notify('Booking cancelled.'); await refreshData() }
  }

  const setVerification = async (worker: Worker) => {
    setBusy(true)
    const { error } = await supabase.from('worker_profiles').update({ verified: !worker.verified }).eq('profile_id', worker.profile_id)
    setBusy(false)
    if (error) notify('Verification update failed: ' + error.message)
    else { notify(worker.verified ? 'Worker verification removed.' : 'Worker verified.'); await refreshData() }
  }

  const title = page === 'Overview' ? (role === 'customer' ? 'Your community, at your service' : role === 'worker' ? 'Your workday' : 'Cooperative operations') : page
  const subtitles: Record<Page, string> = {
    Overview: role === 'customer' ? 'Find trusted local help while supporting fair work.' : role === 'worker' ? 'Your assigned jobs, earnings and member benefits.' : 'Manage requests, members and cooperative transparency.',
    'Find workers': 'Browse verified cooperative members and request a service.',
    'My bookings': 'Track service requests created by your signed-in account.',
    'My jobs': 'Only jobs assigned to your worker account appear here.',
    'Earnings & welfare': 'Your completed work and welfare allocations.',
    Workforce: 'Review worker applications, profiles and verification status.',
    Customers: 'View registered customer accounts and their contact details.',
    'Allocation desk': 'Assign incoming requests to verified cooperative members.',
    'Demand insights': 'Booking-derived service demand, not a simulated AI prediction.',
    Payments: 'Completed jobs and the transparent 75 / 10 / 15 allocation.',
  }

  return (
    <div className="cc-layout">
      <aside className="cc-sidebar">
        <div className="cc-brand"><span className="cc-brand-mark">co</span><span><strong>coopconnect</strong><small>WORKER-OWNED SERVICES</small></span></div>
        <div className="cc-side-label">YOUR WORKSPACE</div>
        <div className="cc-role-card"><span className="cc-role-icon">{role === 'customer' ? '⌂' : role === 'worker' ? '✳' : '▦'}</span><span><small>Signed in as</small><strong>{roleName(role)}</strong><em>{email}</em></span></div>
        <div className="cc-side-label cc-nav-label">{role === 'customer' ? 'CUSTOMER SPACE' : role === 'worker' ? 'WORKER SPACE' : 'COOPERATIVE ADMIN'}</div>
        <nav className="cc-nav">{navigation[role].map((item) => <button key={item.label} className={'cc-nav-item ' + (page === item.label ? 'active' : '')} onClick={() => setPage(item.label)}><span>{item.icon}</span><strong>{item.label}</strong>{item.label === 'My bookings' && bookings.length > 0 && <i>{bookings.length}</i>}</button>)}</nav>
        <div className="cc-sidebar-bottom"><div className="cc-community-card"><span>⌖</span><div><strong>{profile.address || 'Indiranagar, Bengaluru'}</strong><small>Saved service area</small></div></div><div className="cc-sidebar-note"><span>♡</span><p>Every booking strengthens our worker community.</p></div><div className="cc-sidebar-footer">A cooperative-powered platform<br />Fair work · Shared prosperity</div></div>
      </aside>

      <section className="cc-main">
        <header className="cc-topbar">
          <div className="cc-breadcrumb">CoopConnect <span>/</span> <strong>{page}</strong></div>
          <div className="cc-top-actions">
            <span className="cc-network"><i /> Secure cooperative workspace</span>
            <button className="cc-icon-button" title="Notifications" onClick={() => notify('You are up to date. New bookings and assignments appear in this workspace.')}>♧</button>
            <button className="cc-profile-button" onClick={() => setProfileOpen(true)} title="Edit your profile">{avatar ? <img src={avatar} alt="" /> : <span className="cc-avatar">{initials(displayName)}</span>}<span><strong>{displayName}</strong><small>{email}</small></span><b>⌄</b></button>
            {profile.role === 'admin' && role !== 'admin' && <button className="cc-signout" onClick={() => { setActiveRole('admin'); setPage('Overview') }}>Admin workspace</button>}
            {role !== 'admin' && <button className="cc-signout" onClick={() => { if (role === 'worker' && !window.confirm('Are you sure you want to continue to your Customer workspace?')) return; setActiveRole(role === 'customer' ? 'worker' : 'customer'); setPage('Overview') }}>{role === 'customer' ? 'Worker workspace' : 'Customer workspace'}</button>}
            <button className="cc-signout" onClick={() => void signOut()}>Sign out</button>
          </div>
        </header>
        <main className="cc-content">
          <div className="cc-page-heading"><div><div className="cc-eyebrow">{role === 'customer' ? 'YOUR COMMUNITY, AT YOUR SERVICE' : role === 'worker' ? 'YOUR COOPERATIVE WORKSPACE' : 'LABOUR COOPERATIVE FEDERATION'}</div><h1>{title}{page === 'Overview' ? <span>, {displayName.split(' ')[0]}</span> : null}</h1><p>{subtitles[page]}</p></div>
            {role === 'customer' && page === 'Overview' && <button className="cc-button cc-primary" onClick={() => setPage('Find workers')}>＋ Book a service</button>}
            {role === 'admin' && page === 'Payments' && <button className="cc-button cc-secondary" onClick={() => exportPayments(payments)}>↓ Export CSV</button>}
          </div>
          {dbError && <div className="cc-alert cc-alert-error"><strong>Supabase request error:</strong> {dbError}<button onClick={() => void refreshData()}>Retry</button></div>}
          {loading && <div className="cc-loading-inline"><span className="cc-spinner" /> Loading your saved workspace data…</div>}

          {!loading && role === 'customer' && page === 'Overview' && <CustomerOverview name={displayName} bookings={bookings} workers={verifiedWorkers} onFind={() => setPage('Find workers')} onBook={(worker) => openBooking(worker, worker.service_categories[0] || 'Repairs')} onService={(service) => openBooking(null, service)} />}
          {!loading && role === 'customer' && page === 'Find workers' && <FindWorkers workers={visibleWorkers} search={search} setSearch={setSearch} category={category} setCategory={setCategory} customerLocation={customerLocation} locationLoading={customerLocationLoading} locationError={customerLocationError} onUseLocation={requestCustomerLocation} onBook={(worker) => openBooking(worker, worker.service_categories[0] || 'Repairs')} />}
          {!loading && role === 'customer' && page === 'My bookings' && <CustomerBookings bookings={bookings} workers={workers} onFind={() => setPage('Find workers')} onCancel={cancelBooking} busy={busy} />}

          {!loading && role === 'worker' && !workers.some((row) => row.profile_id === profile.id) && <WorkerRegistration profile={profile} onSubmitted={async () => { await refreshData(); notify('Worker application submitted. It is pending admin verification.') }} />}
          {!loading && role === 'worker' && workers.some((row) => row.profile_id === profile.id && !row.verified) && <section className="cc-panel"><span className="cc-eyebrow">APPLICATION RECEIVED</span><h2>Waiting for cooperative verification</h2><p>Your worker details have been submitted. The admin team will review your application. You can switch back to your Customer workspace while you wait.</p></section>}
          {!loading && role === 'worker' && workers.some((row) => row.profile_id === profile.id && row.verified) && page === 'Overview' && <WorkerOverview name={displayName} profile={profile} bookings={workerJobs} payments={myPayments} welfare={myWelfare} onNavigate={setPage} onUpdate={updateJob} busy={busy} />}
          {!loading && role === 'worker' && workers.some((row) => row.profile_id === profile.id && row.verified) && page === 'My jobs' && <WorkerJobs bookings={workerJobs} onUpdate={updateJob} busy={busy} />}
          {!loading && role === 'worker' && workers.some((row) => row.profile_id === profile.id && row.verified) && page === 'Earnings & welfare' && <WorkerWelfare payments={myPayments} welfare={myWelfare} />}

          {!loading && role === 'admin' && page === 'Overview' && <AdminOverview bookings={bookings} workers={workers} onNavigate={setPage} sosActive={sosActive} sosText={sosText} onSos={() => { const next = !sosActive; setSosActive(next); setSosText(next ? 'Demo SOS toggled at ' + new Date().toLocaleTimeString() : 'Demo signal reset at ' + new Date().toLocaleTimeString()); notify(next ? 'Local SOS demo triggered. No ESP32 signal was sent.' : 'SOS demo reset.') }} />}
          {!loading && role === 'admin' && page === 'Workforce' && <Workforce workers={workers.filter((worker) => (worker.display_name + ' ' + worker.service_categories.join(' ') + ' ' + worker.skills.join(' ')).toLowerCase().includes(workforceSearch.toLowerCase()))} members={members} search={workforceSearch} setSearch={setWorkforceSearch} onVerify={setVerification} busy={busy} />}
          {!loading && role === 'admin' && page === 'Customers' && <CustomerDirectory members={members.filter((member) => member.role === 'customer')} />}
          {!loading && role === 'admin' && page === 'Allocation desk' && <AllocationDesk bookings={pendingBookings} workers={verifiedWorkers} choices={assignments} setChoice={(id, value) => setAssignments((current) => ({ ...current, [id]: value }))} onAssign={assignJob} busy={busy} />}
          {!loading && role === 'admin' && page === 'Demand insights' && <DemandInsights bookings={bookings} period={period} setPeriod={setPeriod} />}
          {!loading && role === 'admin' && page === 'Payments' && <Payments payments={payments} showSplit={showSplit} setShowSplit={setShowSplit} />}

          <footer className="cc-footer"><span>Built on cooperative values</span><span>Fair work · Shared prosperity · Community trust</span></footer>
        </main>
      </section>

      {profileOpen && <ProfileDialog profile={profile} role={role} worker={workers.find((row) => row.profile_id === profile.id) || null} onClose={() => setProfileOpen(false)} onSaved={async () => { await refreshProfile(); await refreshData(); setProfileOpen(false); notify('Your profile has been saved.') }} />}
      {bookingOpen && role === 'customer' && <BookingDialog worker={bookingWorker} category={bookingCategory} priority={bookingPriority} busy={busy} setPriority={setBookingPriority} onClose={() => setBookingOpen(false)} onSubmit={createBooking} />}
      {toast && <div className="cc-toast"><span>✓</span><p>{toast}</p><button onClick={() => setToast('')}>×</button></div>}
    </div>
  )
}

function CustomerOverview({ name, bookings, workers, onFind, onBook, onService }: { name: string; bookings: Booking[]; workers: Worker[]; onFind: () => void; onBook: (worker: Worker) => void; onService: (service: string) => void }) {
  const active = bookings.filter((booking) => !['completed','cancelled'].includes(booking.status))
  return <div className="cc-stack">
    <section className="cc-hero cc-customer-hero"><div><span className="cc-hero-kicker">PEOPLE FIRST. ALWAYS.</span><h2>Good work starts<br />with <em>good people.</em></h2><p>Welcome, {name}. Book verified local professionals while supporting fair cooperative livelihoods.</p><div className="cc-hero-actions"><button className="cc-button cc-light" onClick={onFind}>Find a worker ↗</button><span className="cc-trust-note">✓ Cooperative-managed · Transparent rates</span></div></div><div className="cc-hero-art"><span className="cc-art-circle"/><span className="cc-art-person">✳</span><span className="cc-art-float">Verified & local</span></div></section>
    <div className="cc-stat-grid"><Stat label="YOUR REQUESTS" value={String(bookings.length).padStart(2,'0')} note="Saved to your account" icon="▤"/><Stat label="ACTIVE REQUESTS" value={String(active.length).padStart(2,'0')} note="Being handled by the cooperative" icon="◷"/><Stat label="COMPLETED SERVICES" value={String(bookings.filter((b) => b.status === 'completed').length).padStart(2,'0')} note="Your service history" icon="✓"/><Stat label="VERIFIED WORKERS" value={String(workers.length).padStart(2,'0')} note="Directory members available" icon="♙"/></div>
    <section className="cc-section"><SectionTitle eyebrow="WHAT DO YOU NEED?" title="Services for everyday life" subtitle="Choose a service to create a booking." action={<button className="cc-link" onClick={onFind}>Explore workers →</button>}/><div className="cc-service-grid">{services.map((service) => <button className="cc-service-card" key={service.name} onClick={() => onService(service.name)}><span className={'cc-service-icon ' + service.tint}>{service.icon}</span><strong>{service.name}</strong><small>{service.detail}</small><i>↗</i></button>)}</div></section>
    <section className="cc-section"><SectionTitle eyebrow="VERIFIED MEMBERS" title="Meet your neighbourhood experts" subtitle="Profiles and indicative rates are maintained by the cooperative." action={<button className="cc-link" onClick={onFind}>View all →</button>}/>{workers.length ? <div className="cc-worker-grid">{workers.slice(0,3).map((worker) => <WorkerCard worker={worker} key={worker.profile_id} onBook={() => onBook(worker)}/>)}</div> : <Empty title="Worker directory is being prepared" text="Verified members appear here when an administrator creates their worker profiles."/>}</section>
    <section className="cc-section"><SectionTitle eyebrow="YOUR ACCOUNT" title="Recent bookings" subtitle="Your requests stay connected to your Google account." action={<button className="cc-link" onClick={onFind}>Book again →</button>}/><div className="cc-panel">{bookings.slice(0,3).map((booking) => <BookingLine key={booking.id} booking={booking}/>)}{bookings.length === 0 && <Empty title="No bookings yet" text="Choose a service above to create your first request."/>}</div></section>
    <div className="cc-note">Priority requests are flagged for cooperative review. Live GPS dispatch and emergency response are not connected.</div>
  </div>
}

function FindWorkers({ workers, search, setSearch, category, setCategory, customerLocation, locationLoading, locationError, onUseLocation, onBook }: { workers: Worker[]; search: string; setSearch: (v: string) => void; category: string; setCategory: (v: string) => void; customerLocation: { latitude: number; longitude: number } | null; locationLoading: boolean; locationError: string; onUseLocation: () => void; onBook: (worker: Worker) => void }) {
  return <div className="cc-stack">
    <div className="cc-search-panel">
      <label className="cc-search"><span>⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search worker, service or skill…"/></label>
      <label className="cc-select-label">Category<select value={category} onChange={(event) => setCategory(event.target.value)}><option>All services</option>{services.map((service) => <option key={service.name}>{service.name}</option>)}</select></label>
      <button className="cc-button cc-secondary cc-location-button" onClick={onUseLocation} disabled={locationLoading}>{locationLoading ? 'Finding you…' : customerLocation ? '↻ Refresh location' : '⌖ Use my location'}</button>
    </div>
    {locationError && <div className="cc-alert cc-alert-error">{locationError}</div>}
    {customerLocation && <div className="cc-location-message">✓ Your location is active. Workers with a saved service location are sorted nearest first. Your location is used only on this device and is not saved.</div>}
    <div className="cc-results-head"><div><h2>{workers.length} verified worker(s)</h2><p>{customerLocation ? 'Sorted by distance where a worker location is available.' : 'Loaded from the cooperative database. Share your location to sort by distance.'}</p></div><span className="cc-badge">Verified profiles only</span></div>
    {workers.length ? <div className="cc-worker-grid cc-large-grid">{workers.map((worker) => {
      const distanceKm = customerLocation && worker.service_latitude != null && worker.service_longitude != null
        ? distanceBetweenKm(customerLocation.latitude, customerLocation.longitude, worker.service_latitude, worker.service_longitude)
        : null
      return <WorkerCard key={worker.profile_id} worker={worker} distanceKm={distanceKm} hasCustomerLocation={Boolean(customerLocation)} onBook={() => onBook(worker)}/>
    })}</div> : <Empty title="No matching workers" text="Try another category or ask the cooperative admin to add verified worker profiles."/>}
  </div>
}
function WorkerCard({ worker, onBook, distanceKm, hasCustomerLocation = false }: { worker: Worker; onBook: () => void; distanceKm?: number | null; hasCustomerLocation?: boolean }) {
  return <article className="cc-worker-card"><div className="cc-worker-top"><span className="cc-worker-avatar">{initials(worker.display_name)}</span><div><strong>{worker.display_name}</strong><small>{worker.service_categories.join(' · ')}</small><span className="cc-verified">✓ Verified cooperative member</span></div><b>★ {Number(worker.rating || 0).toFixed(1)}</b></div><p>{worker.bio || worker.skills.join(' · ') || 'Skilled cooperative worker.'}</p><div className="cc-worker-meta"><span>⌖ {worker.service_area}</span><span>◷ {worker.experience_years} year(s)</span></div>{hasCustomerLocation && <div className="cc-distance-line">{distanceKm == null ? 'Worker has not added a location yet' : '⌖ ' + (distanceKm < 1 ? Math.round(distanceKm * 1000) + ' m away' : distanceKm.toFixed(1) + ' km away')}</div>}<div className="cc-worker-skills">{worker.skills.slice(0,4).map((skill) => <i key={skill}>{skill}</i>)}</div><div className="cc-worker-footer"><span><strong>{money(Number(worker.hourly_rate))}</strong><small>Indicative cooperative rate</small></span><button className="cc-button cc-primary" onClick={onBook}>Request worker →</button></div></article>
}

function CustomerBookings({ bookings, workers, onFind, onCancel, busy }: { bookings: Booking[]; workers: Worker[]; onFind: () => void; onCancel: (id: string) => void; busy: boolean }) {
  const workerMap = new Map(workers.map((worker) => [worker.profile_id, worker.display_name]))
  const active = bookings.filter((booking) => !['completed','cancelled'].includes(booking.status)).length
  return <div className="cc-stack"><div className="cc-stat-grid cc-three"><Stat label="ALL REQUESTS" value={String(bookings.length).padStart(2,'0')} note="Your booking history" icon="▤"/><Stat label="ACTIVE" value={String(active).padStart(2,'0')} note="Not yet completed" icon="◷"/><Stat label="COMPLETED" value={String(bookings.filter((b) => b.status === 'completed').length).padStart(2,'0')} note="Finished services" icon="✓"/></div><section className="cc-panel"><div className="cc-panel-head"><div><h2>Your service requests</h2><p>Requests are private to your customer account.</p></div><button className="cc-button cc-primary" onClick={onFind}>＋ New booking</button></div>{bookings.map((booking) => <div className="cc-booking-line" key={booking.id}><span className={'cc-booking-symbol ' + (booking.priority ? 'urgent' : '')}>{booking.priority ? '!' : '⌂'}</span><div className="cc-booking-main"><strong>{booking.service_title}</strong><small>{booking.id.slice(0,8)} · {workerMap.get(booking.worker_id || '') || 'Awaiting worker assignment'}</small><small>⌖ {booking.address}</small>{booking.description && <p>{booking.description}</p>}</div><div className="cc-booking-date"><strong>{dateLabel(booking.scheduled_date)}</strong><small>{booking.scheduled_time}</small></div><div className="cc-booking-end"><span className={'cc-status ' + statusClass(booking.status)}>{statusLabel(booking.status)}</span><strong>{money(Number(booking.amount))}</strong>{['requested','emergency','assigned'].includes(booking.status) && <button className="cc-text-danger" disabled={busy} onClick={() => onCancel(booking.id)}>Cancel request</button>}</div></div>)}{bookings.length === 0 && <Empty title="No bookings yet" text="Find a verified local worker and create your first request."/>}</section></div>
}

function WorkerOverview({ name, profile, bookings, payments, welfare, onNavigate, onUpdate, busy }: { name: string; profile: UserProfile; bookings: Booking[]; payments: Payment[]; welfare: Welfare[]; onNavigate: (page: Page) => void; onUpdate: (booking: Booking, status: 'accepted' | 'in_progress' | 'completed') => void; busy: boolean }) {
  const open = bookings.filter((booking) => booking.worker_id === profile.id && !['completed','cancelled'].includes(booking.status))
  const earnings = payments.reduce((sum, row) => sum + Number(row.worker_share), 0)
  const saved = welfare.reduce((sum, row) => sum + Number(row.contribution_amount), 0)
  return <div className="cc-stack"><section className="cc-hero cc-worker-hero"><div><span className="cc-hero-kicker">YOUR SKILLS POWER THE COMMUNITY</span><h2>Your work matters,<br/><em>{name.split(' ')[0]}.</em></h2><p>Only jobs assigned to your verified cooperative account appear here.</p><button className="cc-button cc-light" onClick={() => onNavigate('My jobs')}>Review my jobs →</button></div><span className="cc-worker-hero-mark">✳</span></section><div className="cc-stat-grid"><Stat label="EARNINGS RECORDED" value={money(earnings)} note="75% worker share on completed jobs" icon="↗"/><Stat label="COMPLETED JOBS" value={String(payments.length)} note="From payment allocation records" icon="✓"/><Stat label="WELFARE CONTRIBUTIONS" value={money(saved)} note="10% of completed job values" icon="♡"/><Stat label="ACTIVE ASSIGNMENTS" value={String(open.length)} note="Assigned to your account" icon="▣"/></div><section className="cc-panel"><div className="cc-panel-head"><div><h2>Your active assignments</h2><p>Accept a job, start work and mark it complete.</p></div><button className="cc-link" onClick={() => onNavigate('My jobs')}>All jobs →</button></div>{open.slice(0,4).map((booking) => <JobRow key={booking.id} booking={booking} onUpdate={onUpdate} busy={busy}/>)}{open.length === 0 && <Empty title="No active assignments" text="New jobs appear here when the cooperative admin assigns a booking to your account."/>}</section></div>
}

function WorkerJobs({ bookings, onUpdate, busy }: { bookings: Booking[]; onUpdate: (booking: Booking, status: 'accepted' | 'in_progress' | 'completed') => void; busy: boolean }) {
  return <div className="cc-stack"><section className="cc-panel"><div className="cc-panel-head"><div><h2>My assigned jobs</h2><p>Updates are saved to Supabase and shared with the customer.</p></div><span className="cc-badge">{bookings.length} record(s)</span></div>{bookings.map((booking) => <JobRow key={booking.id} booking={booking} onUpdate={onUpdate} busy={busy}/>)}{bookings.length === 0 && <Empty title="No jobs assigned yet" text="Ask your cooperative admin to allocate a customer request to your worker profile."/>}</section></div>
}

function JobRow({ booking, onUpdate, busy }: { booking: Booking; onUpdate: (booking: Booking, status: 'accepted' | 'in_progress' | 'completed') => void; busy: boolean }) {
  const next = booking.status === 'assigned' ? 'accepted' : booking.status === 'accepted' ? 'in_progress' : booking.status === 'in_progress' ? 'completed' : null
  const label = next === 'accepted' ? 'Accept job' : next === 'in_progress' ? 'Start work' : next === 'completed' ? 'Mark complete' : 'Job completed'
  return <div className="cc-job-line"><span className="cc-booking-symbol">{booking.priority ? '!' : '✳'}</span><div className="cc-booking-main"><strong>{booking.service_title}</strong><small>{dateLabel(booking.scheduled_date)} · {booking.scheduled_time} · {booking.id.slice(0,8)}</small><small>⌖ {booking.address}</small><p>{booking.description || 'Customer service request'}</p></div><div className="cc-job-right"><span className={'cc-status ' + statusClass(booking.status)}>{statusLabel(booking.status)}</span><strong>{money(Number(booking.amount)*0.75)}</strong><small>Your 75% share</small>{next ? <button className="cc-button cc-primary" disabled={busy} onClick={() => onUpdate(booking,next)}>{label} →</button> : <span className="cc-complete-mark">✓ Completed</span>}</div></div>
}

function WorkerWelfare({ payments, welfare }: { payments: Payment[]; welfare: Welfare[] }) {
  const earnings = payments.reduce((sum,row) => sum + Number(row.worker_share),0)
  const saved = welfare.reduce((sum,row) => sum + Number(row.contribution_amount),0)
  return <div className="cc-stack"><div className="cc-stat-grid cc-three"><Stat label="YOUR EARNINGS" value={money(earnings)} note="75% worker allocation" icon="↗"/><Stat label="WELFARE FUND" value={money(saved)} note="10% cooperative allocation" icon="♡"/><Stat label="COMPLETED JOBS" value={String(payments.length)} note="Recorded completions" icon="✓"/></div><div className="cc-two-col"><section className="cc-panel"><div className="cc-panel-head"><div><h2>Member contributions</h2><p>Welfare rows created for completed work.</p></div></div>{welfare.map((row) => <div className="cc-payment-row" key={row.id}><div><strong>Booking {row.booking_id.slice(0,8)}</strong><small>{dateLabel(row.created_at.slice(0,10))}</small></div><strong>{money(Number(row.contribution_amount))}</strong></div>)}{welfare.length === 0 && <Empty title="No welfare contributions yet" text="When you complete a job, the 10% contribution is recorded automatically."/>}</section><section className="cc-panel cc-tint-panel"><span className="cc-service-icon peach">♡</span><h2>How the job value is shared</h2><SplitBar/><p className="cc-muted">Accounting allocation only. Insurance coverage and bank transfers are not activated by this app.</p></section></div></div>
}

function AdminOverview({ bookings, workers, onNavigate, sosActive, sosText, onSos }: { bookings: Booking[]; workers: Worker[]; onNavigate: (page: Page) => void; sosActive: boolean; sosText: string; onSos: () => void }) {
  const waiting = bookings.filter((booking) => ['requested','emergency'].includes(booking.status))
  const value = bookings.filter((booking) => booking.status === 'completed').reduce((sum,booking) => sum + Number(booking.amount),0)
  return <div className="cc-stack"><section className="cc-hero cc-admin-hero"><div><span className="cc-hero-kicker">COOPERATIVE OPERATIONS</span><h2>Fair work grows<br/>when we <em>grow together.</em></h2><p>Manage real booking records, worker verification and cooperative job allocation.</p><button className="cc-button cc-light" onClick={() => onNavigate('Allocation desk')}>Open allocation desk →</button></div><div className="cc-admin-count"><strong>{waiting.length}</strong><small>Requests waiting for assignment</small></div></section><div className="cc-stat-grid"><Stat label="OPEN REQUESTS" value={String(waiting.length)} note="Awaiting assignment" icon="▣"/><Stat label="WORKER PROFILES" value={String(workers.length)} note="Cooperative directory" icon="♙"/><Stat label="VERIFIED WORKERS" value={String(workers.filter((row) => row.verified).length)} note="Visible to customers" icon="✓"/><Stat label="COMPLETED JOB VALUE" value={money(value)} note="Recorded booking value" icon="₹"/></div><div className="cc-two-col"><section className="cc-panel"><div className="cc-panel-head"><div><h2>Incoming requests</h2><p>Customer bookings waiting for allocation.</p></div><button className="cc-link" onClick={() => onNavigate('Allocation desk')}>Assign →</button></div>{waiting.slice(0,5).map((booking) => <BookingLine key={booking.id} booking={booking}/>)}{waiting.length === 0 && <Empty title="No requests waiting" text="New customer bookings will appear here."/>}</section><section className="cc-panel cc-sos-panel"><div className="cc-panel-head"><div><span className="cc-eyebrow">EMBEDDED MODALITY DEMO</span><h2>Co-op safety node</h2></div><span className="cc-badge">ESP32 concept</span></div><button className={'cc-sos-device ' + (sosActive ? 'active' : '')} onClick={onSos}><i/><strong>SOS</strong><small>CLICK TO TEST</small></button><p>{sosText}. Local UI simulation only; no ESP32 is connected.</p></section></div><section className="cc-panel"><div className="cc-panel-head"><div><h2>Cooperative tools</h2><p>Each shortcut opens a data view.</p></div></div><div className="cc-tool-grid"><button onClick={() => onNavigate('Workforce')}>♙<strong>Workforce</strong><small>Profiles and verification</small></button><button onClick={() => onNavigate('Demand insights')}>⌁<strong>Demand insights</strong><small>Actual booking counts</small></button><button onClick={() => onNavigate('Payments')}>₹<strong>Payment records</strong><small>75 / 10 / 15 allocation</small></button></div></section></div>
}

function Workforce({ workers, members, search, setSearch, onVerify, busy }: { workers: Worker[]; members: UserProfile[]; search: string; setSearch: (v: string) => void; onVerify: (worker: Worker) => void; busy: boolean }) {
  return <div className="cc-stack"><div className="cc-search-panel"><label className="cc-search"><span>⌕</span><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search worker, service or skill…"/></label><span className="cc-badge">{workers.length} profile(s)</span></div><div className="cc-worker-grid cc-large-grid">{workers.map((worker) => { const member=members.find((row)=>row.id===worker.profile_id); return <article className="cc-worker-card" key={worker.profile_id}><div className="cc-worker-top"><span className="cc-worker-avatar">{initials(worker.display_name)}</span><div><strong>{worker.display_name}</strong><small>{member?.email || 'Email unavailable'}</small><small>{member?.phone || 'Phone not provided'} · {member?.address || worker.service_area || 'Address not provided'}</small><small>{worker.service_categories.join(' · ')}</small><span className={worker.verified ? 'cc-verified' : 'cc-unverified'}>{worker.verified ? '✓ Verified' : '○ Pending verification'}</span></div><b>★ {Number(worker.rating || 0).toFixed(1)}</b></div><p>{worker.bio || worker.skills.join(' · ') || 'No summary provided.'}</p><div className="cc-worker-meta"><span>{worker.experience_years} years</span><span>{money(Number(worker.hourly_rate))}</span><span>{worker.jobs_completed} jobs</span></div><div className="cc-worker-skills">{worker.skills.map((skill) => <i key={skill}>{skill}</i>)}</div><button className={'cc-button ' + (worker.verified ? 'cc-secondary' : 'cc-primary')} disabled={busy} onClick={() => onVerify(worker)}>{worker.verified ? 'Remove verification' : 'Verify worker'}</button></article>})}</div>{workers.length === 0 && <Empty title="No worker applications yet" text="Workers can apply from their Customer account using the Worker workspace switch."/>}</div>
}
function CustomerDirectory({members}:{members:UserProfile[]}) {
 return <section className="cc-panel"><div className="cc-panel-head"><div><h2>Registered customers</h2><p>{members.length} customer account(s). Visible only to cooperative admins.</p></div></div>{members.map((member)=><div className="cc-booking-line" key={member.id}><span className="cc-worker-avatar">{initials(member.full_name||member.email)}</span><div className="cc-booking-main"><strong>{member.full_name||'Name not provided'}</strong><small>{member.email}</small><small>{member.phone||'Phone not provided'} · {member.address||'Address not provided'}</small></div></div>)}{members.length===0&&<Empty title="No customers found" text="Customer accounts appear after Google sign-in."/>}</section>
}

function AllocationDesk({ bookings, workers, choices, setChoice, onAssign, busy }: { bookings: Booking[]; workers: Worker[]; choices: Record<string,string>; setChoice: (id: string,v: string) => void; onAssign: (id: string,workerId: string) => void; busy: boolean }) {
  return <div className="cc-stack"><div className="cc-note">Assignments are saved in Supabase. Only verified worker profiles can be assigned; workers see jobs in their own workspace.</div><section className="cc-panel"><div className="cc-panel-head"><div><h2>Requests waiting for action</h2><p>{bookings.length} request(s) in the allocation queue.</p></div><span className="cc-badge">{workers.length} verified worker(s)</span></div>{bookings.map((booking) => <div className="cc-allocation-row" key={booking.id}><div><strong>{booking.service_title}{booking.priority ? ' · URGENT' : ''}</strong><small>{booking.id.slice(0,8)} · {dateLabel(booking.scheduled_date)} · {booking.scheduled_time}</small><small>{booking.address}</small><strong>{money(Number(booking.amount))}</strong></div><div className="cc-allocation-controls"><label>Assign worker<select value={choices[booking.id] || booking.preferred_worker_id || ''} onChange={(e) => setChoice(booking.id,e.target.value)}><option value="">Choose verified worker…</option>{workers.map((worker) => <option key={worker.profile_id} value={worker.profile_id}>{worker.display_name} — {worker.service_categories.join(', ')}</option>)}</select></label><button className="cc-button cc-primary" disabled={busy || !workers.length} onClick={() => onAssign(booking.id,choices[booking.id] || booking.preferred_worker_id || '')}>Assign job →</button></div></div>)}{bookings.length === 0 && <Empty title="Allocation queue is clear" text="New customer requests appear here."/>}{workers.length === 0 && <div className="cc-alert cc-alert-warn">Add and verify worker profiles before assigning requests.</div>}</section></div>
}

function DemandInsights({ bookings, period, setPeriod }: { bookings: Booking[]; period: 'week' | 'month'; setPeriod: (v: 'week' | 'month') => void }) {
  const days = period === 'week' ? 7 : 30
  const recent = bookings.filter((booking) => (Date.now() - new Date(booking.created_at).getTime()) / 86400000 <= days)
  const counts = services.map((service) => ({name:service.name,count:recent.filter((booking) => booking.service_category === service.name).length})).sort((a,b) => b.count-a.count)
  const max = Math.max(1,...counts.map((row) => row.count))
  return <div className="cc-stack"><section className="cc-panel"><div className="cc-panel-head"><div><h2>Booking demand</h2><p>Calculated from saved bookings, not a trained AI model.</p></div><div className="cc-segmented"><button className={period === 'week' ? 'active' : ''} onClick={() => setPeriod('week')}>7 days</button><button className={period === 'month' ? 'active' : ''} onClick={() => setPeriod('month')}>30 days</button></div></div><div className="cc-stat-grid cc-three"><Stat label="TOTAL BOOKINGS" value={String(bookings.length)} note="Visible cooperative records" icon="▤"/><Stat label="RECENT REQUESTS" value={String(recent.length)} note="Selected period" icon="◷"/><Stat label="PRIORITY REQUESTS" value={String(bookings.filter((b) => b.priority).length)} note="Marked emergency" icon="!"/></div>{counts.map((row) => <div className="cc-demand-bar" key={row.name}><div><strong>{row.name}</strong><span>{row.count} booking(s)</span></div><i><b style={{width:(row.count/max*100)+'%'}}/></i></div>)}</section><div className="cc-note">This view reports actual booking counts. Predictive AI and live GPS workforce allocation are not implemented.</div></div>
}

function Payments({ payments, showSplit, setShowSplit }: { payments: Payment[]; showSplit: boolean; setShowSplit: (v: boolean) => void }) {
  const total = payments.reduce((sum,row) => sum + Number(row.gross_amount),0)
  const worker = payments.reduce((sum,row) => sum + Number(row.worker_share),0)
  const welfare = payments.reduce((sum,row) => sum + Number(row.welfare_share),0)
  const ops = payments.reduce((sum,row) => sum + Number(row.operations_share),0)
  return <div className="cc-stack"><section className="cc-hero cc-admin-hero cc-pay-hero"><div><span className="cc-hero-kicker">TRANSPARENT BY DESIGN</span><h2>Every rupee has<br/><em>a clear purpose.</em></h2><p>Completed jobs create auditable allocation records automatically.</p></div><div className="cc-admin-count"><strong>{money(total)}</strong><small>Completed job value</small></div></section><div className="cc-stat-grid"><Stat label="WORKER · 75%" value={money(worker)} note="Worker allocation" icon="♙"/><Stat label="WELFARE · 10%" value={money(welfare)} note="Cooperative welfare" icon="♡"/><Stat label="OPERATIONS · 15%" value={money(ops)} note="Cooperative operations" icon="↗"/><Stat label="COMPLETED RECORDS" value={String(payments.length)} note="Calculated allocations" icon="✓"/></div><section className="cc-panel"><div className="cc-panel-head"><div><h2>Transparent distribution</h2><p>Applied when a worker completes a job.</p></div><button className="cc-link" onClick={() => setShowSplit(!showSplit)}>{showSplit ? 'Hide split' : 'Show split'}</button></div>{showSplit && <SplitBar/>}{payments.map((payment) => <div className="cc-payment-row" key={payment.id}><div><strong>Booking {payment.booking_id.slice(0,8)}</strong><small>{dateLabel(payment.created_at.slice(0,10))} · {payment.payment_status}</small></div><div><small>Gross</small><strong>{money(Number(payment.gross_amount))}</strong></div><div><small>Worker / Welfare / Ops</small><strong>{money(Number(payment.worker_share))} / {money(Number(payment.welfare_share))} / {money(Number(payment.operations_share))}</strong></div></div>)}{payments.length === 0 && <Empty title="No payment allocations yet" text="When an assigned worker completes a job, the database records the accounting split. No bank transfer is initiated."/>}</section><div className="cc-note">These are accounting allocations only. A payment gateway and bank settlement are not connected.</div></div>
}

function BookingLine({ booking }: { booking: Booking }) {
  return <div className="cc-booking-line"><span className={'cc-booking-symbol ' + (booking.priority ? 'urgent' : '')}>{booking.priority ? '!' : '⌂'}</span><div className="cc-booking-main"><strong>{booking.service_title}</strong><small>{dateLabel(booking.scheduled_date)} · {booking.scheduled_time}</small><small>{booking.address}</small></div><div className="cc-booking-end"><span className={'cc-status ' + statusClass(booking.status)}>{statusLabel(booking.status)}</span><strong>{money(Number(booking.amount))}</strong></div></div>
}
function Stat({ label,value,note,icon }: {label:string;value:string;note:string;icon:string}) { return <article className="cc-stat"><span>{icon}</span><small>{label}</small><strong>{value}</strong><em>{note}</em></article> }
function SectionTitle({eyebrow,title,subtitle,action}:{eyebrow:string;title:string;subtitle:string;action?:ReactNode}) { return <div className="cc-section-title"><div><span className="cc-eyebrow">{eyebrow}</span><h2>{title}</h2><p>{subtitle}</p></div>{action}</div> }
function Empty({title,text}:{title:string;text:string}) { return <div className="cc-empty"><span>✳</span><strong>{title}</strong><p>{text}</p></div> }
function SplitBar() { return <div className="cc-split-visual"><div><span>Worker receives</span><strong>75%</strong><i><b style={{width:'75%'}}/></i></div><div><span>Welfare fund</span><strong>10%</strong><i><b style={{width:'10%'}}/></i></div><div><span>Operations</span><strong>15%</strong><i><b style={{width:'15%'}}/></i></div></div> }

function ProfileDialog({profile,role,worker,onClose,onSaved}:{profile:UserProfile;role:AppRole;worker:Worker|null;onClose:()=>void;onSaved:()=>Promise<void>}) {
  const [name,setName]=useState(profile.full_name || '')
  const [phone,setPhone]=useState(profile.phone || '')
  const [address,setAddress]=useState(profile.address || '')
  const [categories,setCategories]=useState((worker?.service_categories || []).join(', '))
  const [skills,setSkills]=useState((worker?.skills || []).join(', '))
  const [experience,setExperience]=useState(String(worker?.experience_years || 0))
  const [rate,setRate]=useState(String(worker?.hourly_rate || 0))
  const [availability,setAvailability]=useState(worker?.availability || 'Available')
  const [bio,setBio]=useState(worker?.bio || '')
  const [serviceCoordinates,setServiceCoordinates]=useState<{latitude:number|null;longitude:number|null}>({latitude:worker?.service_latitude ?? null,longitude:worker?.service_longitude ?? null})
  const [locationLoading,setLocationLoading]=useState(false)
  const [locationMessage,setLocationMessage]=useState('')
  const [saving,setSaving]=useState(false)
  const [error,setError]=useState('')
  const captureServiceLocation=async()=>{
    setLocationLoading(true);setLocationMessage('')
    try{
      const coords=await getCurrentCoordinates()
      setServiceCoordinates({latitude:Number(coords.latitude.toFixed(3)),longitude:Number(coords.longitude.toFixed(3))})
      setLocationMessage('Approximate location captured. Save your profile to share it with customers.')
    }catch(locationError){
      setLocationMessage(locationError instanceof Error?locationError.message:'Could not access your location.')
    }finally{setLocationLoading(false)}
  }
  const save=async(event:FormEvent)=>{
    event.preventDefault();setSaving(true);setError('')
    const {error:profileError}=await supabase.from('profiles').update({full_name:name.trim(),phone:phone.trim(),address:address.trim()}).eq('id',profile.id)
    if(profileError){setError(profileError.message);setSaving(false);return}
    if(role==='worker'){
      const workerPayload={display_name:name.trim() || profile.email,service_categories:categories.split(',').map(v=>v.trim()).filter(Boolean),skills:skills.split(',').map(v=>v.trim()).filter(Boolean),experience_years:Math.max(0,Number(experience)||0),hourly_rate:Math.max(0,Number(rate)||0),availability,service_area:address.trim(),service_latitude:serviceCoordinates.latitude,service_longitude:serviceCoordinates.longitude,bio}
      const result=worker
        ? await supabase.from('worker_profiles').update(workerPayload).eq('profile_id',profile.id)
        : await supabase.from('worker_profiles').insert({profile_id:profile.id,...workerPayload,verified:false})
      if(result.error){setError(result.error.message);setSaving(false);return}
    }
    setSaving(false);await onSaved()
  }
  return <div className="cc-modal-backdrop" onMouseDown={(event)=>{if(event.target===event.currentTarget)onClose()}}><section className="cc-modal"><div className="cc-modal-head"><div><span className="cc-eyebrow">ACCOUNT SETTINGS</span><h2>Your profile</h2><p>Your Google identity and saved details appear throughout your workspace.</p></div><button className="cc-modal-close" onClick={onClose}>×</button></div><form onSubmit={save}><div className="cc-profile-summary"><span className="cc-avatar">{initials(name || profile.email)}</span><div><strong>{profile.email}</strong><small>{roleName(role)} · Role managed by the cooperative</small></div></div><label>Display name<input value={name} onChange={(e)=>setName(e.target.value)} required/></label><label>Phone number<input value={phone} onChange={(e)=>setPhone(e.target.value)} placeholder="+91…"/></label><label>Service area / address<textarea value={address} onChange={(e)=>setAddress(e.target.value)} rows={2} placeholder="Locality or service address"/></label>{role==='worker'&&<div className="cc-worker-settings"><span className="cc-eyebrow">WORKER PROFILE</span><label>Service categories<input value={categories} onChange={(e)=>setCategories(e.target.value)} placeholder="Electrical, Plumbing"/></label><label>Skills<input value={skills} onChange={(e)=>setSkills(e.target.value)} placeholder="Wiring, Fan repair"/></label><div className="cc-form-grid"><label>Experience (years)<input type="number" min="0" value={experience} onChange={(e)=>setExperience(e.target.value)}/></label><label>Indicative rate (₹)<input type="number" min="0" value={rate} onChange={(e)=>setRate(e.target.value)}/></label></div><label>Availability<select value={availability} onChange={(e)=>setAvailability(e.target.value)}><option>Available</option><option>Available today</option><option>Available in 30 min</option><option>Unavailable</option></select></label><div className="cc-location-setting"><button type="button" className="cc-button cc-secondary" onClick={()=>void captureServiceLocation()} disabled={locationLoading}>{locationLoading?'Getting location…':serviceCoordinates.latitude==null?'⌖ Use my current location':'↻ Update service location'}</button><small>{serviceCoordinates.latitude==null?'Share an approximate location so customers can see how far away you are.':'Approximate service location is ready and will be saved with your profile.'}</small>{locationMessage&&<small className="cc-location-status">{locationMessage}</small>}</div><label>About you<textarea rows={3} value={bio} onChange={(e)=>setBio(e.target.value)}/></label><p className="cc-muted">Editing your profile does not grant verification. A cooperative administrator must verify the worker record.</p></div>}{error&&<div className="cc-alert cc-alert-error">{error}</div>}<div className="cc-modal-actions"><button type="button" className="cc-button cc-secondary" onClick={onClose}>Close</button><button className="cc-button cc-primary" disabled={saving}>{saving?'Saving…':'Save profile'}</button></div></form></section></div>
}

function WorkerRegistration({profile,onSubmitted}:{profile:UserProfile;onSubmitted:()=>Promise<void>}) {
 const [name,setName]=useState(profile.full_name||''); const [phone,setPhone]=useState(profile.phone||''); const [address,setAddress]=useState(profile.address||''); const [categories,setCategories]=useState<string[]>([]); const [skills,setSkills]=useState(''); const [experience,setExperience]=useState(''); const [rate,setRate]=useState(''); const [availability,setAvailability]=useState('Available'); const [bio,setBio]=useState(''); const [saving,setSaving]=useState(false); const [error,setError]=useState('');
 const toggle=(value:string)=>setCategories((current)=>current.includes(value)?current.filter((v)=>v!==value):[...current,value]);
 const submit=async(event:FormEvent)=>{event.preventDefault();setSaving(true);setError('');
  const {error:profileError}=await supabase.from('profiles').update({full_name:name.trim(),phone:phone.trim(),address:address.trim()}).eq('id',profile.id);
  if(profileError){setError(profileError.message);setSaving(false);return}
  const {error:workerError}=await supabase.from('worker_profiles').insert({profile_id:profile.id,display_name:name.trim(),service_categories:categories,skills:skills.split(',').map(v=>v.trim()).filter(Boolean),experience_years:Number(experience),hourly_rate:Number(rate),availability,service_area:address.trim(),bio,verified:false});
  if(workerError){setError(workerError.message);setSaving(false);return}
  setSaving(false);await onSubmitted();
 };
 return <section className="cc-panel"><div className="cc-panel-head"><div><span className="cc-eyebrow">WORKER APPLICATION</span><h2>Tell us about your work</h2><p>Submit your details for cooperative review. Your customer account stays active.</p></div></div><form className="cc-modal-form" onSubmit={submit}><div className="cc-form-grid"><label>Full name<input value={name} onChange={e=>setName(e.target.value)} required/></label><label>Phone number<input value={phone} onChange={e=>setPhone(e.target.value)} required/></label></div><label>Full address<input value={address} onChange={e=>setAddress(e.target.value)} placeholder="House / street / locality / city / PIN" required/></label><label>What work can you do? <span className="cc-muted">Select all that apply</span></label><div className="cc-worker-skills">{['Electrical','Plumbing','Cleaning','Carpentry','Repairs','Care'].map(v=><label key={v}><input type="checkbox" checked={categories.includes(v)} onChange={()=>toggle(v)}/>{v}</label>)}</div><label>Skills (comma separated)<input value={skills} onChange={e=>setSkills(e.target.value)} placeholder="Wiring, fan repair, pipe fitting" required/></label><div className="cc-form-grid"><label>Experience (years)<input type="number" min="0" max="60" value={experience} onChange={e=>setExperience(e.target.value)} required/></label><label>Expected rate (₹)<input type="number" min="0" value={rate} onChange={e=>setRate(e.target.value)} required/></label></div><label>Availability<select value={availability} onChange={e=>setAvailability(e.target.value)}><option>Available</option><option>Available today</option><option>Available in 30 min</option><option>Unavailable</option></select></label><label>About your experience<textarea rows={3} value={bio} onChange={e=>setBio(e.target.value)} required/></label>{error&&<div className="cc-alert cc-alert-error">{error}</div>}<button className="cc-button cc-primary" disabled={saving||categories.length===0}>{saving?'Submitting…':'Submit worker application'}</button></form></section>
}

function BookingDialog({worker,category,priority,busy,setPriority,onClose,onSubmit}:{worker:Worker|null;category:string;priority:boolean;busy:boolean;setPriority:(v:boolean)=>void;onClose:()=>void;onSubmit:(draft:{category:string;title:string;description:string;date:string;time:string;address:string;amount:number;priority:boolean})=>void}) {
  const [service,setService]=useState(category)
  const [description,setDescription]=useState('')
  const [date,setDate]=useState(today())
  const [time,setTime]=useState('10:30')
  const [address,setAddress]=useState('')
  const [amount,setAmount]=useState(String(worker?.hourly_rate || 700))
  const submit=(event:FormEvent)=>{event.preventDefault();onSubmit({category:service,title:(worker?.service_categories[0]||service)+' service',description,date,time,address,amount:Number(amount)||0,priority})}
  return <div className="cc-modal-backdrop" onMouseDown={(event)=>{if(event.target===event.currentTarget)onClose()}}><section className="cc-modal"><div className="cc-modal-head"><div><span className="cc-eyebrow">{priority?'PRIORITY REQUEST':'NEW SERVICE REQUEST'}</span><h2>{priority?'Request urgent help':'Book a cooperative service'}</h2><p>{worker?'Preferred worker: '+worker.display_name:'The cooperative will allocate a verified worker.'}</p></div><button className="cc-modal-close" onClick={onClose}>×</button></div><form onSubmit={submit}><label>Service category<select value={service} onChange={(e)=>setService(e.target.value)}>{services.map((row)=><option key={row.name}>{row.name}</option>)}</select></label><div className="cc-form-grid"><label>Preferred date<input type="date" min={today()} value={date} onChange={(e)=>setDate(e.target.value)} required/></label><label>Time slot<input type="time" value={time} onChange={(e)=>setTime(e.target.value)} required/></label></div><label>Service address<input value={address} onChange={(e)=>setAddress(e.target.value)} placeholder="House number, street, locality" required/></label><label>Describe the work<textarea value={description} onChange={(e)=>setDescription(e.target.value)} rows={3} placeholder="Tell the cooperative what needs attention…"/></label><label>Estimated service amount (₹)<input type="number" min="0" value={amount} onChange={(e)=>setAmount(e.target.value)} required/></label><label className="cc-check-row"><input type="checkbox" checked={priority} onChange={(e)=>setPriority(e.target.checked)}/> Mark as emergency / priority request</label><div className="cc-modal-actions"><button type="button" className="cc-button cc-secondary" onClick={onClose}>Cancel</button><button className="cc-button cc-primary" disabled={busy}>{busy?'Saving booking…':priority?'Send priority request':'Confirm booking'}</button></div><p className="cc-muted">Booking is saved to Supabase. No payment is collected at booking time.</p></form></section></div>
}

function exportPayments(rows:Payment[]) {
  const data=[['Booking ID','Gross amount','Worker share','Welfare share','Operations share','Status','Created'],...rows.map((row)=>[row.booking_id,row.gross_amount,row.worker_share,row.welfare_share,row.operations_share,row.payment_status,row.created_at])]
  const csv=data.map((line)=>line.map((cell)=>'"'+String(cell).replace(/"/g,'""')+'"').join(',')).join('\n')
  const blob=new Blob([csv],{type:'text/csv;charset=utf-8;'})
  const url=URL.createObjectURL(blob)
  const link=document.createElement('a');link.href=url;link.download='coopconnect-payment-records.csv';link.click();URL.revokeObjectURL(url)
}
