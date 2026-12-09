import { useMemo, useState } from 'react'

type Role = 'customer' | 'worker' | 'admin'
type Page = 'Overview' | 'Find workers' | 'My bookings' | 'My jobs' | 'Earnings & welfare' | 'Workforce' | 'Allocation desk' | 'Demand insights' | 'Payments'
type Booking = {
  id: string
  service: string
  worker: string
  date: string
  time: string
  address: string
  amount: number
  status: 'Confirmed' | 'Awaiting assignment' | 'In progress' | 'Completed' | 'Emergency request'
  priority?: boolean
}

type Worker = {
  id: number
  name: string
  initials: string
  service: string
  category: string
  rating: string
  reviews: number
  distance: string
  experience: string
  jobs: number
  price: number
  availability: string
  tint: string
  skills: string[]
}

const workers: Worker[] = [
  { id: 1, name: 'Ravi Kumar', initials: 'RK', service: 'Electrician', category: 'Electrical', rating: '4.9', reviews: 128, distance: '2.1 km', experience: '8 years experience', jobs: 312, price: 750, availability: 'Available today', tint: 'mint', skills: ['Wiring', 'Fan repair', 'Switchboards'] },
  { id: 2, name: 'Mahesh B.', initials: 'MB', service: 'Plumber', category: 'Plumbing', rating: '4.8', reviews: 96, distance: '1.4 km', experience: '6 years experience', jobs: 204, price: 650, availability: 'Available in 30 min', tint: 'blue', skills: ['Leak repair', 'Pipes', 'Fittings'] },
  { id: 3, name: 'Asha Devi', initials: 'AD', service: 'Home cleaner', category: 'Cleaning', rating: '4.9', reviews: 87, distance: '3.0 km', experience: '5 years experience', jobs: 176, price: 550, availability: 'Available tomorrow', tint: 'peach', skills: ['Deep cleaning', 'Kitchen', 'Move-in'] },
  { id: 4, name: 'Suresh N.', initials: 'SN', service: 'Carpenter', category: 'Carpentry', rating: '4.7', reviews: 74, distance: '2.8 km', experience: '10 years experience', jobs: 241, price: 800, availability: 'Available today', tint: 'lilac', skills: ['Furniture', 'Doors', 'Repairs'] },
  { id: 5, name: 'Farhan Ali', initials: 'FA', service: 'Appliance technician', category: 'Repairs', rating: '4.8', reviews: 65, distance: '3.4 km', experience: '7 years experience', jobs: 153, price: 700, availability: 'Available today', tint: 'yellow', skills: ['Washing machine', 'Fridge', 'Mixer'] },
  { id: 6, name: 'Lakshmi R.', initials: 'LR', service: 'Caregiver', category: 'Care', rating: '5.0', reviews: 42, distance: '4.2 km', experience: '9 years experience', jobs: 98, price: 900, availability: 'Available tomorrow', tint: 'rose', skills: ['Elder care', 'Companionship', 'Daily support'] },
]

const services = [
  { name: 'Electrical', detail: 'Wiring, repairs & fittings', icon: 'ϟ', color: 'mint' },
  { name: 'Plumbing', detail: 'Leaks, taps & pipe work', icon: '◉', color: 'blue' },
  { name: 'Cleaning', detail: 'Home & deep cleaning', icon: '✳', color: 'peach' },
  { name: 'Carpentry', detail: 'Furniture & woodwork', icon: '⌁', color: 'lilac' },
  { name: 'Repairs', detail: 'Appliances & maintenance', icon: '⌘', color: 'yellow' },
  { name: 'Care', detail: 'Trusted personal care', icon: '♡', color: 'rose' },
]

const initialBookings: Booking[] = [
  { id: 'CC-2048', service: 'Electrical repair', worker: 'Ravi Kumar', date: 'Today, 9 Dec', time: '10:30 AM', address: '12th Main, Indiranagar', amount: 750, status: 'Confirmed' },
  { id: 'CC-2041', service: 'Kitchen tap repair', worker: 'Mahesh B.', date: '11 Dec, Fri', time: '11:00 AM', address: 'Indiranagar, Bengaluru', amount: 650, status: 'Completed' },
]

const split = (amount: number) => ({ worker: amount * 0.75, welfare: amount * 0.1, cooperative: amount * 0.15 })
const money = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`

function App() {
  const [role, setRole] = useState<Role>('customer')
  const [page, setPage] = useState<Page>('Overview')
  const [bookings, setBookings] = useState<Booking[]>(initialBookings)
  const [selectedWorker, setSelectedWorker] = useState<Worker | null>(null)
  const [bookingOpen, setBookingOpen] = useState(false)
  const [emergencyOpen, setEmergencyOpen] = useState(false)
  const [bookingDate, setBookingDate] = useState('Today, 9 Dec')
  const [bookingTime, setBookingTime] = useState('10:30 AM')
  const [bookingAddress, setBookingAddress] = useState('12th Main, Indiranagar')
  const [bookingIssue, setBookingIssue] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('All services')
  const [search, setSearch] = useState('')
  const [toast, setToast] = useState('')
  const [forecastMode, setForecastMode] = useState<'week' | 'month'>('week')
  const [sosActive, setSosActive] = useState(false)
  const [hardwareLog, setHardwareLog] = useState('No recent signal')
  const [showFairSplit, setShowFairSplit] = useState(true)

  const navByRole: Record<Role, { label: Page; icon: string }[]> = {
    customer: [
      { label: 'Overview', icon: '⌂' },
      { label: 'Find workers', icon: '⌕' },
      { label: 'My bookings', icon: '▤' },
    ],
    worker: [
      { label: 'Overview', icon: '⌂' },
      { label: 'My jobs', icon: '▣' },
      { label: 'Earnings & welfare', icon: '↗' },
    ],
    admin: [
      { label: 'Overview', icon: '⌂' },
      { label: 'Workforce', icon: '♙' },
      { label: 'Allocation desk', icon: '⇄' },
      { label: 'Demand insights', icon: '⌁' },
      { label: 'Payments', icon: '₹' },
    ],
  }

  const filteredWorkers = useMemo(() => workers.filter((worker) => {
    const matchesCategory = categoryFilter === 'All services' || worker.category === categoryFilter
    const matchesSearch = `${worker.name} ${worker.service} ${worker.skills.join(' ')}`.toLowerCase().includes(search.toLowerCase())
    return matchesCategory && matchesSearch
  }), [categoryFilter, search])

  const navigate = (next: Page) => setPage(next)
  const changeRole = (next: Role) => {
    setRole(next)
    setPage('Overview')
  }

  const openBooking = (worker: Worker, emergency = false) => {
    setSelectedWorker(worker)
    setEmergencyOpen(emergency)
    setBookingIssue(emergency ? 'Urgent home service request' : '')
    setBookingOpen(true)
  }

  const confirmBooking = () => {
    if (!selectedWorker) return
    const newBooking: Booking = {
      id: `CC-${Math.floor(2100 + Math.random() * 700)}`,
      service: `${selectedWorker.service} service`,
      worker: selectedWorker.name,
      date: bookingDate,
      time: bookingTime,
      address: bookingAddress,
      amount: selectedWorker.price,
      status: emergencyOpen ? 'Emergency request' : 'Awaiting assignment',
      priority: emergencyOpen,
    }
    setBookings((current) => [newBooking, ...current])
    setBookingOpen(false)
    setPage('My bookings')
    setRole('customer')
    setToast(emergencyOpen ? 'Emergency request sent to the cooperative desk.' : 'Booking request sent. The cooperative will confirm your worker.')
    window.setTimeout(() => setToast(''), 3800)
  }

  const updateBookingStatus = (id: string, status: Booking['status']) => {
    setBookings((current) => current.map((booking) => booking.id === id ? { ...booking, status } : booking))
    setToast(status === 'Completed' ? 'Job marked complete. Earnings split is ready.' : 'Job status updated.')
    window.setTimeout(() => setToast(''), 3200)
  }

  const triggerHardware = () => {
    const next = !sosActive
    setSosActive(next)
    setHardwareLog(next ? 'SOS test signal received · Demo mode' : 'SOS signal reset · Demo mode')
  }

  const pageTitle = page === 'Overview' ? (role === 'customer' ? 'Good morning' : role === 'worker' ? 'Your workday' : 'Cooperative overview') : page

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-lockup">
          <div className="brand-mark">co</div>
          <div><div className="brand-name">coopconnect</div><div className="brand-subtitle">WORKER-OWNED SERVICES</div></div>
        </div>
        <div className="workspace-label">WORKSPACE</div>
        <div className="role-switcher">
          <span className="role-icon">{role === 'customer' ? '⌂' : role === 'worker' ? '♙' : '▦'}</span>
          <div className="role-select-wrap">
            <span className="role-caption">Viewing as</span>
            <select aria-label="Choose workspace" value={role} onChange={(event) => changeRole(event.target.value as Role)}>
              <option value="customer">Customer</option>
              <option value="worker">Cooperative worker</option>
              <option value="admin">Cooperative admin</option>
            </select>
          </div>
          <span className="chevron">⌄</span>
        </div>
        <div className="nav-heading">{role === 'customer' ? 'YOUR ACCOUNT' : role === 'worker' ? 'WORKER SPACE' : 'COOPERATIVE'}</div>
        <nav className="side-nav" aria-label="Main navigation">
          {navByRole[role].map((item) => (
            <button key={item.label} className={`nav-item ${page === item.label ? 'active' : ''}`} onClick={() => navigate(item.label)}>
              <span className="nav-icon">{item.icon}</span><span>{item.label}</span>
              {item.label === 'My bookings' && bookings.length > 2 && <span className="nav-count">{bookings.length}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="location-card">
            <div className="location-pin">⌖</div>
            <div><strong>Indiranagar, Bengaluru</strong><span>Community service area</span></div>
            <span className="online-dot" />
          </div>
          <div className="sidebar-note"><span className="heart-mark">♡</span><span>Every booking strengthens<br />our worker community.</span></div>
          <div className="sidebar-footer">A cooperative-powered platform<br />© 2026 CoopConnect</div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">CoopConnect <span>/</span> <strong>{page}</strong></div>
          <div className="topbar-actions">
            <div className="co-op-status"><span className="online-dot" /> Cooperative network active</div>
            <button className="icon-button" aria-label="Notifications" onClick={() => setToast('You are all caught up on notifications.')}>♧<i /></button>
            <div className="user-chip"><div className="user-avatar">{role === 'customer' ? 'SP' : role === 'worker' ? 'RK' : 'AD'}</div><div><strong>{role === 'customer' ? 'Sevanth P.' : role === 'worker' ? 'Ravi Kumar' : 'Admin team'}</strong><span>{role === 'customer' ? 'Community member' : role === 'worker' ? 'Verified electrician' : 'Federation admin'}</span></div></div>
          </div>
        </header>

        <div className="content-wrap">
          <div className="page-heading-row">
            <div><div className="eyebrow">{role === 'customer' ? 'YOUR COMMUNITY, AT YOUR SERVICE' : role === 'worker' ? 'YOUR COOPERATIVE WORKSPACE' : 'LABOUR COOPERATIVE FEDERATION'}</div><h1>{pageTitle}{page === 'Overview' && <span className="wave">{role === 'customer' ? ', Sevanth' : role === 'worker' ? ', Ravi' : ''}</span>}</h1><p className="page-subtitle">{getPageSubtitle(role, page)}</p></div>
            {role === 'customer' && <button className="button button-primary heading-action" onClick={() => navigate('Find workers')}><span>＋</span> Book a service</button>}
            {role === 'worker' && <div className="verified-pill"><span>✓</span> Verified worker</div>}
            {role === 'admin' && <div className="live-pill"><span className="online-dot" /> Live cooperative overview</div>}
          </div>

          {role === 'customer' && page === 'Overview' && <CustomerOverview onFind={() => navigate('Find workers')} onBook={openBooking} onEmergency={(worker) => openBooking(worker, true)} bookings={bookings} />}
          {role === 'customer' && page === 'Find workers' && <FindWorkers workers={filteredWorkers} categoryFilter={categoryFilter} setCategoryFilter={setCategoryFilter} search={search} setSearch={setSearch} onBook={openBooking} />}
          {role === 'customer' && page === 'My bookings' && <CustomerBookings bookings={bookings} onFind={() => navigate('Find workers')} />}

          {role === 'worker' && page === 'Overview' && <WorkerOverview bookings={bookings} onUpdate={updateBookingStatus} onNavigate={navigate} />}
          {role === 'worker' && page === 'My jobs' && <WorkerJobs bookings={bookings} onUpdate={updateBookingStatus} />}
          {role === 'worker' && page === 'Earnings & welfare' && <WorkerWelfare bookings={bookings} />}

          {role === 'admin' && page === 'Overview' && <AdminOverview bookings={bookings} onNavigate={navigate} sosActive={sosActive} onHardware={triggerHardware} hardwareLog={hardwareLog} />}
          {role === 'admin' && page === 'Workforce' && <Workforce />}
          {role === 'admin' && page === 'Allocation desk' && <AllocationDesk bookings={bookings} onUpdate={updateBookingStatus} />}
          {role === 'admin' && page === 'Demand insights' && <DemandInsights mode={forecastMode} setMode={setForecastMode} />}
          {role === 'admin' && page === 'Payments' && <Payments bookings={bookings} showFairSplit={showFairSplit} setShowFairSplit={setShowFairSplit} />}

          <footer className="content-footer"><span>Built on cooperative values</span><span>Fair work · Shared prosperity · Community trust</span></footer>
        </div>
      </main>

      {bookingOpen && selectedWorker && <BookingModal worker={selectedWorker} emergency={emergencyOpen} date={bookingDate} setDate={setBookingDate} time={bookingTime} setTime={setBookingTime} address={bookingAddress} setAddress={setBookingAddress} issue={bookingIssue} setIssue={setBookingIssue} onClose={() => setBookingOpen(false)} onConfirm={confirmBooking} />}
      {toast && <div className="toast"><span className="toast-check">✓</span>{toast}<button onClick={() => setToast('')} aria-label="Dismiss notification">×</button></div>}
    </div>
  )
}

function getPageSubtitle(role: Role, page: Page) {
  if (page !== 'Overview') {
    const descriptions: Partial<Record<Page, string>> = {
      'Find workers': 'Find skilled, verified cooperative members near your neighbourhood.',
      'My bookings': 'Keep track of your service requests and appointments.',
      'My jobs': 'Review new assignments and keep your service status up to date.',
      'Earnings & welfare': 'A clear view of your earnings, savings and member benefits.',
      Workforce: 'A verified directory of skilled cooperative members.',
      'Allocation desk': 'Match incoming service requests with available, nearby workers.',
      'Demand insights': 'Use the planning preview to prepare the cooperative workforce.',
      Payments: 'Transparent job-value distribution across workers and the cooperative.',
    }
    return descriptions[page] || ''
  }
  if (role === 'customer') return 'Find reliable local help while supporting fair work in your community.'
  if (role === 'worker') return 'Your skills power the community. Here’s what’s happening today.'
  return 'A shared view of bookings, member livelihoods and local service demand.'
}

function CustomerOverview({ onFind, onBook, onEmergency, bookings }: { onFind: () => void; onBook: (worker: Worker) => void; onEmergency: (worker: Worker) => void; bookings: Booking[] }) {
  const active = bookings.find((booking) => booking.status !== 'Completed')
  return <div className="dashboard-stack">
    <section className="hero-card">
      <div className="hero-copy"><div className="hero-kicker"><span className="sparkle">✳</span> PEOPLE FIRST. ALWAYS.</div><h2>Good work starts<br />with <em>good people.</em></h2><p>Book trusted local professionals, knowing every service supports a fairer livelihood for cooperative workers.</p><div className="hero-actions"><button className="button button-light" onClick={onFind}>Find a worker <span>↗</span></button><span className="hero-trust"><span className="avatar-stack"><i>R</i><i>M</i><i>A</i></span> Trusted by your neighbourhood</span></div></div>
      <div className="hero-art"><div className="hero-orbit orbit-one"/><div className="hero-orbit orbit-two"/><div className="hero-figure"><div className="figure-head"/><div className="figure-body"/><div className="figure-tool">✳</div></div><div className="hero-floating-card"><span className="float-check">✓</span><div><strong>Verified & local</strong><small>Community recommended</small></div></div><div className="hero-art-caption">SKILLED HANDS, STRONGER COMMUNITIES</div></div>
      <div className="hero-blob" />
    </section>

    <section className="quick-stats">
      <div className="quick-stat"><span className="stat-icon mint-icon">♙</span><div><strong>240+</strong><span>Verified workers</span></div></div>
      <div className="quick-stat"><span className="stat-icon blue-icon">✦</span><div><strong>4.8 / 5</strong><span>Community rating</span></div></div>
      <div className="quick-stat"><span className="stat-icon peach-icon">♡</span><div><strong>₹1.2L+</strong><span>Worker earnings this month</span></div></div>
      <div className="quick-stat"><span className="stat-icon lilac-icon">⌖</span><div><strong>3.5 km</strong><span>Average service radius</span></div></div>
    </section>

    <section className="section-block">
      <div className="section-heading"><div><div className="eyebrow">WHAT DO YOU NEED?</div><h2>Services for everyday life</h2><p>Skilled help, close to home.</p></div><button className="text-link" onClick={onFind}>Explore all services <span>→</span></button></div>
      <div className="service-grid">{services.map((service) => <button key={service.name} className="service-card" onClick={onFind}><div className={`service-art ${service.color}`}><span>{service.icon}</span><i className="service-arrow">↗</i></div><strong>{service.name}</strong><small>{service.detail}</small></button>)}</div>
    </section>

    <section className="section-block worker-section">
      <div className="section-heading"><div><div className="eyebrow">COMMUNITY FAVOURITES</div><h2>Meet your neighbourhood experts</h2><p>Verified skills. Fair rates. People you can trust.</p></div><button className="text-link" onClick={onFind}>View all workers <span>→</span></button></div>
      <div className="worker-grid">{workers.slice(0, 3).map((worker) => <WorkerCard key={worker.id} worker={worker} onBook={() => onBook(worker)} />)}</div>
    </section>

    <section className="bottom-feature-grid">
      <div className="next-booking-card"><div className="card-overline">YOUR NEXT APPOINTMENT</div>{active ? <><div className="appointment-title"><div className="appointment-icon">ϟ</div><div><strong>{active.service}</strong><span>with {active.worker}</span></div><span className="status-chip">{active.status}</span></div><div className="appointment-meta"><span>▦ {active.date}</span><span>◷ {active.time}</span><span>⌖ {active.address}</span></div></> : <div className="empty-booking">No upcoming bookings. Find a local expert to get started.</div>}<div className="card-bottom-link"><span>Need to make a change?</span><button onClick={onFind}>Manage bookings →</button></div></div>
      <div className="emergency-card"><div className="emergency-icon">!</div><div><div className="card-overline">HERE WHEN YOU NEED US</div><h3>Something urgent?</h3><p>Request priority help from available cooperative workers in your area.</p><button className="emergency-link" onClick={() => onEmergency(workers[0])}>Request emergency service <span>↗</span></button></div><div className="emergency-watermark">+</div></div>
    </section>
  </div>
}

function WorkerCard({ worker, onBook }: { worker: Worker; onBook: () => void }) {
  return <article className="worker-card"><div className="worker-card-top"><div className={`worker-avatar ${worker.tint}`}>{worker.initials}</div><div className="worker-identity"><strong>{worker.name}</strong><span>{worker.service}</span><small className="verified-line"><span>✓</span> ID & skills verified</small></div><span className="rating">★ {worker.rating}</span></div><div className="worker-card-details"><span>⌖ {worker.distance} away</span><span>◷ {worker.experience}</span></div><div className="worker-card-footer"><div><strong>From {money(worker.price)}</strong><small>Fair cooperative rate</small></div><button className="button button-outline" onClick={onBook}>Book <span>→</span></button></div></article>
}

function FindWorkers({ workers: visible, categoryFilter, setCategoryFilter, search, setSearch, onBook }: { workers: Worker[]; categoryFilter: string; setCategoryFilter: (v: string) => void; search: string; setSearch: (v: string) => void; onBook: (worker: Worker) => void }) {
  return <div className="dashboard-stack"><div className="search-panel"><div className="search-box"><span>⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search a service, skill or worker..." /><kbd>⌘ K</kbd></div><div className="search-location"><span>⌖</span><div><small>YOUR LOCATION</small><strong>Indiranagar, Bengaluru</strong></div><span className="chevron">⌄</span></div></div><div className="filter-row"><span>Filter by service</span>{['All services', ...services.map((service) => service.name)].map((name) => <button key={name} className={`filter-chip ${categoryFilter === name ? 'selected' : ''}`} onClick={() => setCategoryFilter(name)}>{name}</button>)}</div><div className="results-heading"><div><h2>{visible.length} verified workers nearby</h2><p>Sorted by availability and distance · Sample location data</p></div><span className="sort-select">Recommended match⌄</span></div><div className="worker-grid large-workers">{visible.map((worker) => <WorkerCard key={worker.id} worker={worker} onBook={() => onBook(worker)} />)}{visible.length === 0 && <div className="empty-state">No workers found for this search. Try another service or skill.</div>}</div><div className="notice-bar"><span>ⓘ</span> Distances and availability shown here are sample prototype data. Live GPS matching is not connected.</div></div>
}

function CustomerBookings({ bookings, onFind }: { bookings: Booking[]; onFind: () => void }) {
  return <div className="dashboard-stack"><div className="booking-summary-row"><div className="summary-tile"><span>ALL REQUESTS</span><strong>{bookings.length.toString().padStart(2, '0')}</strong></div><div className="summary-tile"><span>IN PROGRESS</span><strong>{bookings.filter((booking) => booking.status !== 'Completed').length.toString().padStart(2, '0')}</strong></div><div className="summary-tile"><span>COMPLETED</span><strong>{bookings.filter((booking) => booking.status === 'Completed').length.toString().padStart(2, '0')}</strong></div></div><div className="list-panel"><div className="panel-heading"><div><h2>Your service requests</h2><p>Every booking is routed through your cooperative.</p></div><button className="button button-primary" onClick={onFind}>＋ New booking</button></div>{bookings.map((booking) => <BookingRow key={booking.id} booking={booking} />)}</div></div>
}

function BookingRow({ booking }: { booking: Booking }) {
  return <div className="booking-row"><div className={`booking-symbol ${booking.priority ? 'urgent-symbol' : ''}`}>{booking.priority ? '!' : booking.service.toLowerCase().includes('electric') ? 'ϟ' : '⌘'}</div><div className="booking-main"><strong>{booking.service}</strong><span>{booking.worker} · {booking.id}</span><small>⌖ {booking.address}</small></div><div className="booking-datetime"><strong>{booking.date}</strong><span>{booking.time}</span></div><div className="booking-row-end"><span className={`status-chip ${booking.priority ? 'priority-status' : ''}`}>{booking.status}</span><strong>{money(booking.amount)}</strong></div></div>
}

function WorkerOverview({ bookings, onUpdate, onNavigate }: { bookings: Booking[]; onUpdate: (id: string, status: Booking['status']) => void; onNavigate: (page: Page) => void }) {
  const ownBookings = bookings.filter((booking) => booking.worker === 'Ravi Kumar' || booking.status === 'Awaiting assignment' || booking.priority)
  return <div className="dashboard-stack"><div className="worker-welcome-card"><div><div className="hero-kicker">TUESDAY · 9 DECEMBER 2026</div><h2>Your skills make a<br /><em>real difference.</em></h2><p>You’re part of a stronger, fairer way to work. Here’s your day at a glance.</p><button className="button button-light" onClick={() => onNavigate('My jobs')}>View my jobs ↗</button></div><div className="worker-welcome-art"><div className="worker-halo"/><div className="worker-person"><i/><b/><span/></div><div className="worker-welcome-note"><strong>8.5 / 10</strong><small>Member trust score</small></div></div></div><div className="worker-metric-grid"><MetricCard label="EARNINGS THIS MONTH" value="₹12,500" change="↑ 12% from last month" icon="↗" tone="mint" /><MetricCard label="JOBS COMPLETED" value="18" change="4 jobs this week" icon="✓" tone="blue" /><MetricCard label="WELFARE SAVINGS" value="₹1,250" change="Insurance contribution active" icon="♡" tone="peach" /></div><div className="two-column-layout"><div className="list-panel"><div className="panel-heading"><div><h2>Today's job requests</h2><p>New work routed through your cooperative</p></div><button className="text-link" onClick={() => onNavigate('My jobs')}>All jobs →</button></div>{ownBookings.slice(0, 3).map((booking) => <div className="job-row" key={booking.id}><div className="job-bullet">{booking.priority ? '!' : 'ϟ'}</div><div className="job-row-main"><strong>{booking.service}</strong><span>{booking.date} · {booking.time}</span><small>{booking.address}</small></div><div className="job-row-action"><strong>{money(split(booking.amount).worker)}</strong>{booking.status === 'Completed' ? <span className="completed-label">✓ Completed</span> : <button className="mini-button" onClick={() => onUpdate(booking.id, booking.status === 'In progress' ? 'Completed' : 'In progress')}>{booking.status === 'In progress' ? 'Complete job' : 'Accept job'}</button>}</div></div>)}</div><WelfareMini onClick={() => onNavigate('Earnings & welfare')} /></div></div>
}

function MetricCard({ label, value, change, icon, tone }: { label: string; value: string; change: string; icon: string; tone: string }) { return <div className="metric-card"><div className={`metric-icon ${tone}`}>{icon}</div><span>{label}</span><strong>{value}</strong><small>{change}</small></div> }

function WelfareMini({ onClick }: { onClick: () => void }) { return <div className="welfare-mini"><div className="welfare-mini-top"><span className="welfare-shield">♡</span><span className="active-pill">ACTIVE</span></div><div className="card-overline">MEMBER PROTECTION</div><h3>Your wellbeing<br />is part of the work.</h3><p>Health cover and member savings are tracked transparently with every completed job.</p><div className="welfare-checks"><span>✓ Health insurance</span><span>✓ Pension contribution</span><span>✓ Savings tracker</span></div><button className="text-link" onClick={onClick}>View welfare details →</button></div> }

function WorkerJobs({ bookings, onUpdate }: { bookings: Booking[]; onUpdate: (id: string, status: Booking['status']) => void }) {
  const jobs = bookings.filter((booking) => booking.status !== 'Completed')
  return <div className="dashboard-stack"><div className="info-banner"><span>✦</span><div><strong>Fair work, fairly distributed.</strong><p>New requests are assigned by skill, availability and proximity. No bidding or undercutting.</p></div></div><div className="list-panel"><div className="panel-heading"><div><h2>Incoming & active jobs</h2><p>{jobs.length} open request(s) in this demo workspace</p></div><span className="live-pill"><span className="online-dot" /> Updating in demo</span></div>{jobs.map((booking) => <div className="job-row roomy-job" key={booking.id}><div className={`job-bullet ${booking.priority ? 'urgent-symbol' : ''}`}>{booking.priority ? '!' : 'ϟ'}</div><div className="job-row-main"><strong>{booking.service} {booking.priority && <span className="urgent-tag">URGENT</span>}</strong><span>{booking.date} · {booking.time} · {booking.id}</span><small>{booking.address} · Customer request</small></div><div className="job-row-action"><strong>{money(split(booking.amount).worker)} <small>your share</small></strong>{booking.status === 'In progress' ? <button className="mini-button" onClick={() => onUpdate(booking.id, 'Completed')}>Mark complete</button> : <button className="mini-button" onClick={() => onUpdate(booking.id, 'In progress')}>Accept job</button>}</div></div>)}{jobs.length === 0 && <div className="empty-state">You’re all caught up. New cooperative assignments will appear here.</div>}</div></div>
}

function WorkerWelfare({ bookings }: { bookings: Booking[] }) {
  const total = bookings.reduce((sum, booking) => sum + (booking.status === 'Completed' ? split(booking.amount).welfare : 0), 0) + 1250
  return <div className="dashboard-stack"><div className="welfare-hero"><div><div className="hero-kicker">MEMBER BENEFITS & SAVINGS</div><h2>Your work supports<br /><em>your future.</em></h2><p>Each completed cooperative job contributes towards shared welfare and your long-term financial security.</p></div><div className="welfare-big-icon">♡</div></div><div className="worker-metric-grid"><MetricCard label="WELFARE CONTRIBUTIONS" value={money(total)} change="Tracked across completed work" icon="♡" tone="mint" /><MetricCard label="HEALTH COVER" value="Active" change="Member protection enabled" icon="＋" tone="blue" /><MetricCard label="PENSION / SAVINGS" value="₹1,250" change="Current tracked balance" icon="⌂" tone="peach" /></div><div className="two-column-layout"><div className="list-panel"><div className="panel-heading"><div><h2>Member protection</h2><p>Benefits linked to your cooperative membership</p></div><span className="active-pill">ALL ACTIVE</span></div><div className="benefit-row"><span className="benefit-icon mint">＋</span><div><strong>Health insurance</strong><small>Member cover status · policy details to be configured</small></div><span className="active-pill">Active</span></div><div className="benefit-row"><span className="benefit-icon blue">⌂</span><div><strong>Pension contribution</strong><small>Cooperative-managed contribution record</small></div><span className="active-pill">Active</span></div><div className="benefit-row"><span className="benefit-icon peach">♧</span><div><strong>Emergency support fund</strong><small>Shared member safety net</small></div><span className="active-pill">Active</span></div></div><div className="fair-split-card"><div className="card-overline">HOW A ₹1,000 JOB IS SHARED</div><h3>Fairness, built into every booking.</h3><SplitBar amount={1000} /><p className="muted-note">Illustrative distribution based on the P73 concept sheet.</p></div></div></div>
}

function AdminOverview({ bookings, onNavigate, sosActive, onHardware, hardwareLog }: { bookings: Booking[]; onNavigate: (page: Page) => void; sosActive: boolean; onHardware: () => void; hardwareLog: string }) {
  const openCount = bookings.filter((booking) => booking.status !== 'Completed').length
  return <div className="dashboard-stack"><div className="admin-hero"><div><div className="hero-kicker">COOPERATIVE OPERATIONS · INDIRANAGAR</div><h2>Good work grows<br />when we <em>grow together.</em></h2><p>One shared view of local jobs, worker livelihoods and community service demand.</p><button className="button button-light" onClick={() => onNavigate('Allocation desk')}>Open allocation desk ↗</button></div><div className="admin-hero-stats"><div><strong>240</strong><span>Verified members</span></div><div><strong>{bookings.length + 2}</strong><span>Bookings this demo</span></div><div><strong>₹1.2L</strong><span>Worker earnings · month</span></div></div></div><div className="admin-kpis"><MetricCard label="OPEN REQUESTS" value={String(openCount).padStart(2, '0')} change="Needs assignment or completion" icon="▣" tone="mint" /><MetricCard label="AVAILABLE WORKERS" value="38" change="Across 6 service categories" icon="♙" tone="blue" /><MetricCard label="AVERAGE JOB VALUE" value="₹780" change="Illustrative cooperative data" icon="₹" tone="peach" /><MetricCard label="MEMBER TRUST" value="4.8 / 5" change="Based on community reviews" icon="✦" tone="lilac" /></div><div className="admin-middle-grid"><div className="list-panel"><div className="panel-heading"><div><h2>Latest service requests</h2><p>Monitor work as it moves through the cooperative</p></div><button className="text-link" onClick={() => onNavigate('Allocation desk')}>Manage requests →</button></div>{bookings.slice(0, 4).map((booking) => <BookingRow key={booking.id} booking={booking} />)}</div><div className="insight-card"><div className="insight-card-head"><div className="card-overline">LOCAL DEMAND PULSE</div><span className="demo-tag">DEMO DATA</span></div><h3>Electrical services</h3><div className="demand-number">+24% <span>forecast demand</span></div><MiniChart /><div className="insight-foot"><span>Next 7 days · simulated trend</span><button className="text-link" onClick={() => onNavigate('Demand insights')}>View insights →</button></div></div></div><div className="admin-bottom-grid"><div className="hardware-card"><div className="hardware-head"><div><div className="card-overline">EMBEDDED SYSTEM DEMO</div><h3>Co-op safety & dispatch node</h3></div><span className="hardware-chip">ESP32 CONCEPT</span></div><div className="hardware-content"><div className={`hardware-device ${sosActive ? 'device-active' : ''}`}><div className="device-light"/><div className="device-button">SOS</div><div className="device-label">CO-OP HUB</div></div><div className="hardware-info"><p>A physical ESP32 button can be wired to send an SOS or worker check-in event to this cooperative interface.</p><div className="hardware-log"><span className={sosActive ? 'red-dot' : 'green-dot'} />{hardwareLog}</div><button className={`button ${sosActive ? 'button-danger' : 'button-outline'}`} onClick={onHardware}>{sosActive ? 'Reset demo signal' : 'Simulate SOS button'}</button></div></div><div className="notice-bar compact-notice">Prototype simulation only · No ESP32 is connected.</div></div><div className="values-card"><div className="values-icon">♡</div><div className="card-overline">OUR COOPERATIVE PROMISE</div><h3>Fair work should<br />feel fair at every step.</h3><p>Transparent pay, worker protections and community-led decisions are part of the service—not add-ons.</p><button className="text-link" onClick={() => onNavigate('Payments')}>Explore fair payments →</button></div></div></div>
}

function Workforce() {
  return <div className="dashboard-stack"><div className="workforce-top"><div className="search-box"><span>⌕</span><input placeholder="Search member name or skill..." /></div><span className="active-pill">240 VERIFIED MEMBERS</span></div><div className="worker-grid large-workers">{workers.map((worker) => <article className="worker-card workforce-card" key={worker.id}><div className="worker-card-top"><div className={`worker-avatar ${worker.tint}`}>{worker.initials}</div><div className="worker-identity"><strong>{worker.name}</strong><span>{worker.service}</span><small className="verified-line"><span>✓</span> ID & skills verified</small></div><span className="rating">★ {worker.rating}</span></div><div className="worker-card-details"><span>{worker.experience}</span><span>{worker.jobs} jobs</span></div><div className="skill-tags">{worker.skills.map((skill) => <span key={skill}>{skill}</span>)}</div><div className="worker-card-footer"><div><strong>{worker.availability}</strong><small>{worker.distance} from service centre</small></div><span className="active-pill">Verified</span></div></article>)}</div><div className="notice-bar"><span>ⓘ</span> Sample worker profiles for the prototype. Identity and certificates are represented as verified demo records.</div></div>
}

function AllocationDesk({ bookings, onUpdate }: { bookings: Booking[]; onUpdate: (id: string, status: Booking['status']) => void }) {
  const requests = bookings.filter((booking) => booking.status !== 'Completed')
  return <div className="dashboard-stack"><div className="allocation-banner"><div className="allocation-symbol">⇄</div><div><strong>Cooperative-first matching</strong><p>Prioritise relevant skill, worker availability and distance—without price bidding.</p></div><span className="demo-tag">MATCHING RULES · SIMULATED</span></div><div className="list-panel"><div className="panel-heading"><div><h2>Requests waiting for action</h2><p>{requests.length} open request(s) · Suggested match uses demo worker data</p></div><span className="live-pill"><span className="online-dot"/>Queue active</span></div>{requests.map((booking, index) => { const worker = workers[index % workers.length]; return <div className="allocation-row" key={booking.id}><div className="allocation-request"><div className="booking-symbol">{booking.priority ? '!' : 'ϟ'}</div><div><strong>{booking.service}</strong><span>{booking.id} · {booking.date}, {booking.time}</span><small>{booking.address}</small></div></div><div className="allocation-match"><span className="eyebrow">SUGGESTED MATCH</span><strong>{worker.name}</strong><small>{worker.service} · {worker.distance} · {worker.availability}</small><span className="match-score">◎ Skill & availability match</span></div><div className="allocation-action"><span className={`status-chip ${booking.priority ? 'priority-status' : ''}`}>{booking.status}</span><button className="mini-button" onClick={() => onUpdate(booking.id, 'In progress')}>Assign & accept</button></div></div>})}{requests.length === 0 && <div className="empty-state">All requests have been handled.</div>}</div><div className="notice-bar"><span>ⓘ</span> The suggested worker list is rule-based sample data. No live GPS or AI matching is active.</div></div>
}

function DemandInsights({ mode, setMode }: { mode: 'week' | 'month'; setMode: (v: 'week' | 'month') => void }) {
  const bars = mode === 'week' ? [38, 52, 46, 70, 58, 82, 64] : [35, 44, 56, 50, 67, 73, 88, 77, 95, 83, 69, 91]
  const labels = mode === 'week' ? ['M', 'T', 'W', 'T', 'F', 'S', 'S'] : ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7', 'W8', 'W9', 'W10', 'W11', 'W12']
  return <div className="dashboard-stack"><div className="notice-bar"><span>✦</span> Forecast preview is illustrative. It is not generated by a trained AI model or live booking history.</div><div className="insight-layout"><div className="list-panel forecast-panel"><div className="panel-heading"><div><h2>Service demand forecast</h2><p>Planning view for cooperative workforce allocation</p></div><div className="segmented-control"><button className={mode === 'week' ? 'selected' : ''} onClick={() => setMode('week')}>7 days</button><button className={mode === 'month' ? 'selected' : ''} onClick={() => setMode('month')}>12 weeks</button></div></div><div className="forecast-summary"><div><span>HIGHEST PROJECTED NEED</span><strong>Electrical</strong><small>+24% sample increase</small></div><div><span>WORKERS TO PLAN FOR</span><strong>8–10</strong><small>Illustrative staffing range</small></div><div><span>DEMAND SIGNAL</span><strong>Moderate ↑</strong><small>Trend-based demo scenario</small></div></div><div className="bar-chart"><div className="chart-gridlines"><i/><i/><i/><i/></div><div className="chart-bars">{bars.map((height, index) => <div className="bar-group" key={`${labels[index]}-${index}`}><div className="chart-bar" style={{ height: `${height}%` }} /><span>{labels[index]}</span></div>)}</div></div><div className="chart-legend"><span><i/> Estimated electrical service demand</span><span>Illustrative units</span></div></div><div className="demand-side"><div className="demand-side-card"><div className="card-overline">SERVICE MIX · SAMPLE</div><h3>What the community needs</h3>{[['Electrical', 82], ['Plumbing', 68], ['Cleaning', 55], ['Repairs', 44], ['Carpentry', 32]].map(([name, val]) => <div className="demand-progress" key={name as string}><div><span>{name}</span><strong>{val}%</strong></div><i><b style={{ width: `${val}%` }}/></i></div>)}</div><div className="demand-side-card peach-side"><div className="side-icon">✦</div><strong>Plan shifts around people.</strong><p>Use demand signals to reduce idle time and avoid overloading the same workers.</p></div></div></div></div>
}

function Payments({ bookings, showFairSplit, setShowFairSplit }: { bookings: Booking[]; showFairSplit: boolean; setShowFairSplit: (v: boolean) => void }) {
  const completed = bookings.filter((booking) => booking.status === 'Completed')
  const total = completed.reduce((sum, booking) => sum + booking.amount, 0) || 1000
  const distribution = split(total)
  return <div className="dashboard-stack"><div className="payments-overview"><div><div className="hero-kicker">TRANSPARENT BY DESIGN</div><h2>Every rupee has<br /><em>a clear purpose.</em></h2><p>Workers know what they earn. Members know what supports the cooperative. No hidden deductions.</p></div><div className="payment-total"><span>COMPLETED JOB VALUE</span><strong>{money(total)}</strong><small>{completed.length || 'Sample'} completed job(s) in this view</small></div></div><div className="two-column-layout"><div className="list-panel"><div className="panel-heading"><div><h2>Illustrative job split</h2><p>Based on the ₹1,000 example in the P73 concept sheet</p></div><button className="text-link" onClick={() => setShowFairSplit(!showFairSplit)}>{showFairSplit ? 'Hide details' : 'Show details'}</button></div>{showFairSplit && <><SplitBar amount={1000} /><div className="split-breakdown"><div><i className="split-dot worker-dot"/><span>Worker receives</span><strong>₹750 · 75%</strong></div><div><i className="split-dot welfare-dot"/><span>Cooperative fund</span><strong>₹100 · 10%</strong></div><div><i className="split-dot platform-dot"/><span>Platform operations</span><strong>₹150 · 15%</strong></div></div></>}</div><div className="fair-split-card"><div className="fair-symbol">₹</div><div className="card-overline">NO HIDDEN DEDUCTIONS</div><h3>Transparent digital payments.</h3><p>Each completed job creates a clear invoice with worker share, welfare contribution and cooperative operations share.</p><div className="fair-points"><span>✓ Clear job-value breakdown</span><span>✓ Member-visible records</span><span>✓ Cooperative oversight</span></div></div></div><div className="list-panel"><div className="panel-heading"><div><h2>Recent job records</h2><p>Payment entries represented in this prototype</p></div><span className="demo-tag">DEMO RECORDS</span></div>{bookings.map((booking) => <div className="payment-row" key={booking.id}><div><strong>{booking.service}</strong><span>{booking.id} · {booking.worker}</span></div><span className={`status-chip ${booking.status === 'Completed' ? '' : 'pending-chip'}`}>{booking.status === 'Completed' ? 'Recorded' : 'Pending'}</span><strong>{money(booking.amount)}</strong></div>)}</div><div className="notice-bar"><span>ⓘ</span> Payment split is a prototype calculation, not a live payment gateway or bank transfer.</div></div>
}

function SplitBar({ amount }: { amount: number }) {
  const parts = split(amount)
  return <div className="split-visual"><div className="split-total"><span>JOB VALUE</span><strong>{money(amount)}</strong></div><div className="split-track"><i className="worker-part"/><i className="welfare-part"/><i className="platform-part"/></div><div className="split-labels"><div><i className="split-dot worker-dot"/><span>Worker</span><strong>{money(parts.worker)}</strong></div><div><i className="split-dot welfare-dot"/><span>Cooperative</span><strong>{money(parts.welfare)}</strong></div><div><i className="split-dot platform-dot"/><span>Operations</span><strong>{money(parts.cooperative)}</strong></div></div></div>
}

function MiniChart() { return <div className="mini-chart"><svg viewBox="0 0 300 90" role="img" aria-label="Illustrative upward demand trend"><path d="M3 77 C34 65 40 58 65 62 S103 50 123 54 S157 31 181 41 S223 13 246 25 S277 9 297 5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/><path d="M3 77 C34 65 40 58 65 62 S103 50 123 54 S157 31 181 41 S223 13 246 25 S277 9 297 5 L297 90 L3 90Z" fill="currentColor" opacity=".08"/><circle cx="246" cy="25" r="4" fill="currentColor"/></svg><div><span>MON</span><span>TUE</span><span>WED</span><span>THU</span><span>FRI</span><span>SAT</span><span>SUN</span></div></div> }

function BookingModal({ worker, emergency, date, setDate, time, setTime, address, setAddress, issue, setIssue, onClose, onConfirm }: { worker: Worker; emergency: boolean; date: string; setDate: (v: string) => void; time: string; setTime: (v: string) => void; address: string; setAddress: (v: string) => void; issue: string; setIssue: (v: string) => void; onClose: () => void; onConfirm: () => void }) {
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="booking-modal" role="dialog" aria-modal="true" aria-labelledby="booking-title"><div className="modal-heading"><div><div className="eyebrow">{emergency ? 'PRIORITY REQUEST' : 'NEW SERVICE BOOKING'}</div><h2 id="booking-title">{emergency ? 'Request urgent help' : 'Book your service'}</h2><p>{emergency ? 'We’ll alert the cooperative allocation desk.' : 'A cooperative coordinator will confirm the appointment.'}</p></div><button className="modal-close" onClick={onClose} aria-label="Close booking">×</button></div><div className="modal-worker"><div className={`worker-avatar ${worker.tint}`}>{worker.initials}</div><div><strong>{worker.name}</strong><span>{worker.service} · Verified cooperative worker</span></div><div className="modal-price">{money(worker.price)}<small>estimated rate</small></div></div><div className="form-grid"><label>Preferred date<select value={date} onChange={(event) => setDate(event.target.value)}><option>Today, 9 Dec</option><option>10 Dec, Thu</option><option>11 Dec, Fri</option><option>12 Dec, Sat</option></select></label><label>Time slot<select value={time} onChange={(event) => setTime(event.target.value)}><option>10:30 AM</option><option>12:00 PM</option><option>2:00 PM</option><option>4:30 PM</option><option>6:00 PM</option></select></label></div><label className="full-label">Service address<input value={address} onChange={(event) => setAddress(event.target.value)} /></label><label className="full-label">What do you need help with?<textarea value={issue} onChange={(event) => setIssue(event.target.value)} placeholder="Describe the issue briefly..." rows={3}/></label><div className="booking-total"><span>Estimated service amount</span><strong>{money(worker.price)}</strong></div><div className="modal-footer"><span>✓ No bidding · Fair cooperative rate</span><button className={`button ${emergency ? 'button-danger' : 'button-primary'}`} onClick={onConfirm}>{emergency ? 'Send priority request' : 'Confirm booking'} <span>→</span></button></div><p className="modal-disclaimer">Prototype booking only. No real worker notification or payment is sent.</p></section></div>
}

export default App
