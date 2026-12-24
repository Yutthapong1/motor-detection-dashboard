import React, { useState, useEffect, useCallback, useRef } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine, ReferenceArea, ResponsiveContainer } from 'recharts';
import { LayoutDashboard, Activity, Cpu, TrendingUp, Gauge, Menu, X, History, Info } from 'lucide-react';

// Set this to your deployed Render backend URL once you have it, e.g.
// const API_BASE_URL = 'https://motor-vibration-backend.onrender.com';
const API_BASE_URL = 'https://motor-fault-detection.onrender.com';

// Light theme for the main content area
const COLORS = {
  bg: '#F8FAFC',
  panel: '#FFFFFF',
  panelAlt: '#F1F5F9',
  border: '#E2E8F0',
  textPrimary: '#0F172A',
  textSecondary: '#64748B',
  amber: '#D97706',
  cyan: '#0891B2',
  red: '#DC2626',
  green: '#16A34A',
};

// Dark palette used only for the left sidebar (matches reference image's nav strip)
const SIDEBAR = {
  bg: '#111827',
  hoverBg: 'rgba(217, 119, 6, 0.15)',
  text: '#94A3B8',
  textActive: '#D97706',
};

// Bearing 6201 (changed from 6201ZZC3) @ 1500rpm no-load. FTF/BPFO/BSF/BPFI
// = datasheet ratio (given "@ 60rpm" i.e. per 1 Hz shaft) x 25 Hz actual
// shaft speed: FTF=0.365 BPFO=2.553 BSF=3.425 BPFI=4.447. Datasheet's BSF
// row already = 2x its BRF row (rolling-element self-rotation freq, not
// separately tracked here) -- the usual ball-defect-strikes-both-races
// convention, matches how this app has always used BSF. 1x/2x/3x are pure
// shaft-speed harmonics, independent of bearing geometry -- unchanged by
// this swap. NOTE: 6201 and 6201ZZC3 normally share identical ball
// count/diameter/pitch-diameter (ZZ=shields, C3=clearance class -- neither
// enters the kinematic fault-frequency formulas), so these ratios would
// kinematically be expected to match the old 6201ZZC3 ones too -- the small
// difference below vs. the previous set is most likely the two numbers
// coming from different reference sources, not a real physical difference.
// Previous (6201ZZC3) @ 1500rpm, for reference: FTF=9.15 BPFO=64.03
// BSF=86.52 BPFI=110.97. Previous (1310rpm, VFD-reduced) 6201ZZC3 set, for
// reference: 1x=21.83 2x=43.67 3x=65.5 FTF=7.99 BPFO=55.92 BSF=75.56 BPFI=96.91
const FAULT_FREQS = [
  { name: '1x', freq: 25, color: COLORS.cyan },
  { name: '2x', freq: 50, color: COLORS.cyan },
  { name: '3x', freq: 75, color: COLORS.cyan },
  { name: 'FTF', freq: 9.125, color: COLORS.red },
  { name: 'BPFO', freq: 63.825, color: COLORS.red },
  { name: 'BSF', freq: 85.625, color: COLORS.red },
  { name: 'BPFI', freq: 111.175, color: COLORS.red },
];

// Thai hover-tooltip text for the Signal Analysis page (Marker Readout panel
// + RMS/Crest Factor/Kurtosis stat cards). Single source -- edit descriptions
// HERE ONLY, both places read from this object, nothing else to touch.
const METRIC_INFO = {
  '1x': 'ความถี่รอบหมุนหลักของเพลามอเตอร์ (running speed) ถ้าแอมพลิจูดสูงผิดปกติ มักบ่งชี้ความไม่สมดุลของโรเตอร์ (unbalance)',
  '2x': 'ฮาร์มอนิกที่ 2 ของความถี่รอบหมุน มักเด่นชัดกรณีเพลาเยื้องศูนย์ (misalignment)',
  '3x': 'ฮาร์มอนิกที่ 3 ของความถี่รอบหมุน มักพบร่วมกับ 1x/2x ในกรณีเยื้องศูนย์รุนแรงหรือชิ้นส่วนหลวม (looseness)',
  'FTF': 'ความถี่ความเสียหายที่ตัวคุม/รังลูกปืน (Cage Fault) คือความถี่การโคจรของชุดลูกปืนทั้งชุดรอบแกนเพลา',
  'BPFO': 'ความถี่ความเสียหายที่รางวิ่งแหวนวงนอก (Outer Race Fault)',
  'BSF': 'ความถี่การหมุนรอบตัวเองของเม็ดลูกปืน บ่งชี้ความเสียหายที่ตัวเม็ดลูกปืน (Ball Defect) ในทางปฏิบัติมักเห็นพีคเด่นที่ 2×BSF',
  'BPFI': 'ความถี่ความเสียหายที่รางวิ่งแหวนวงใน (Inner Race Fault)',
  'RMS': 'รากที่สองของค่าเฉลี่ยกำลังสองของสัญญาณ บ่งบอกระดับพลังงาน/ความรุนแรงของการสั่นสะเทือนโดยรวม',
  'Crest Factor': 'อัตราส่วนค่าพีคสูงสุดต่อค่า RMS ใช้ตรวจจับแรงกระแทกแหลมคมที่ดู RMS เพียงอย่างเดียวอาจมองไม่เห็น',
  'Kurtosis': 'ค่าความโด่งของสัญญาณ ค่าสูงบ่งชี้ลักษณะกระแทกเป็นพัก ๆ ซึ่งพบได้บ่อยในระยะเริ่มต้นของความเสียหายตลับลูกปืน',
  'Velocity RMS': 'ความเร็วการสั่นสะเทือนแบบ RMS (mm/s) ในย่านความถี่กว้าง ใช้ตัดสินระดับความรุนแรงของเครื่องตาม ISO 10816-1 (Class I: เครื่องขนาดเล็ก ไม่เกิน 15 kW, Zone A-D) บอกว่าเครื่องสั่นแรงแค่ไหน ไม่ได้บอกว่าตลับลูกปืนเสียแบบไหน (ดูที่สเปกตรัมและ marker)',
};

const CHANNELS = [
  { id: 'x', label: 'แกน X' },
  { id: 'y', label: 'แกน Y' },
  { id: 'z', label: 'แกน Z' },
];

// Hoisted from OverviewPage so HistoryPage's label filter can use the same list.
const TRAINING_LABELS = ['normal', 'bpfo', 'bpfi', 'ftf', 'bsf'];

// Machine severity = broadband velocity RMS in mm/s, ISO 10816-1 class I (small machines, motors up to 15 kW):
// Zone A < 0.71 <= B < 1.8 <= C < 4.5 <= D. The backend sends its own zone_bounds with every velocity value (single
// source of truth); these are the fallback and what the Trend page draws -- keep in sync with VEL_ZONE_BOUNDS in main.py.
const VEL_DEFAULT_BOUNDS = [0.71, 1.8, 4.5];
const VEL_ZONES = [
  { id: 'A', color: '#16A34A', label: 'ดีมาก', desc: 'ระดับของเครื่องใหม่' },
  { id: 'B', color: '#65A30D', label: 'ปกติ', desc: 'เดินเครื่องต่อเนื่องได้' },
  { id: 'C', color: '#D97706', label: 'เฝ้าระวัง', desc: 'ไม่ควรเดินเครื่องต่อเนื่องระยะยาว' },
  { id: 'D', color: '#DC2626', label: 'อันตราย', desc: 'รุนแรงพอจะทำให้เครื่องเสียหาย' },
];

function velZoneIndex(v, bounds = VEL_DEFAULT_BOUNDS) {
  if (v == null || Number.isNaN(Number(v))) return -1;
  if (v < bounds[0]) return 0;
  if (v < bounds[1]) return 1;
  if (v < bounds[2]) return 2;
  return 3;
}

function velZone(v, bounds = VEL_DEFAULT_BOUNDS) {
  const i = velZoneIndex(v, bounds);
  return i < 0 ? null : VEL_ZONES[i];
}

// Position (0-100 %) on a bar whose four zones have equal width; zone D is drawn up to 2.5x its lower bound.
function velBarPercent(v, bounds = VEL_DEFAULT_BOUNDS) {
  const i = velZoneIndex(v, bounds);
  if (i < 0) return 0;
  const lo = i === 0 ? 0 : bounds[i - 1];
  const hi = i === 3 ? bounds[2] * 2.5 : bounds[i];
  const frac = Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
  return (i + frac) * 25;
}

function formatDuration(ms) {
  const sec = Math.floor(ms / 1000);
  if (sec < 60) return `${sec} วิ`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} นาที ${sec % 60} วิ`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} ชม. ${min % 60} นาที`;
  const day = Math.floor(hr / 24);
  return `${day} วัน ${hr % 24} ชม.`;
}

function zipSpectrum(freqs, mags) {
  if (!freqs || !mags) return [];
  return freqs.map((f, i) => ({ freq: Math.round(f * 10) / 10, mag: mags[i] }));
}

function zipWaveform(raw, fs) {
  if (!raw) return [];
  return raw.map((v, i) => ({ t: Math.round((i / fs) * 1000) / 1000, v }));
}

function getAmplitudeAt(spectrumPoints, targetFreq) {
  if (!spectrumPoints || spectrumPoints.length === 0) return 0;
  let closest = spectrumPoints[0];
  let minDiff = Math.abs(closest.freq - targetFreq);
  for (const p of spectrumPoints) {
    const diff = Math.abs(p.freq - targetFreq);
    if (diff < minDiff) { minDiff = diff; closest = p; }
  }
  return closest.mag;
}

function useDeviceList() {
  const [devices, setDevices] = useState([]);
  useEffect(() => {
    let cancelled = false;
    async function fetchDevices() {
      try {
        const res = await fetch(`${API_BASE_URL}/devices`);
        if (res.ok && !cancelled) setDevices(await res.json());
      } catch (e) {
        // non-critical
      }
    }
    fetchDevices();
    const interval = setInterval(fetchDevices, 15000); // pick up new units coming online
    return () => { cancelled = true; clearInterval(interval); };
  }, []);
  return devices;
}

function useApiData(deviceId) {
  const [latest, setLatest] = useState(null);
  const [history, setHistory] = useState([]);
  const [severity, setSeverity] = useState(null);
  const deviceRef = useRef(deviceId); // always the currently selected device
  deviceRef.current = deviceId;
  const [session, setSession] = useState({ label: 'unlabeled', trial: 0 });
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sessionBusy, setSessionBusy] = useState(false);
  const [sessionError, setSessionError] = useState(null);

  const fetchLatest = useCallback(async () => {
    if (!deviceId) return;
    try {
      const res = await fetch(`${API_BASE_URL}/latest?device_id=${deviceId}`);
      if (!res.ok) throw new Error(`/latest returned HTTP ${res.status}`);
      setLatest(await res.json());
      setError(null);
    } catch (e) {
      setError(e.message || 'Could not reach backend');
    } finally {
      setLoading(false);
    }
  }, [deviceId]);

  const fetchHistory = useCallback(async () => {
    if (!deviceId) return;
    try {
      const res = await fetch(`${API_BASE_URL}/history?device_id=${deviceId}&limit=30`);
      if (res.ok) setHistory(await res.json());
    } catch (e) {
      // non-critical -- don't let a history hiccup override the main connection status
    }
  }, [deviceId]);

  // Machine severity (velocity RMS, power-averaged over the last ~10 batches). A 404/old backend just leaves it null.
  const fetchSeverity = useCallback(async () => {
    if (!deviceId) return;
    try {
      const res = await fetch(`${API_BASE_URL}/severity?device_id=${deviceId}&n=10`);
      if (res.ok) {
        const data = await res.json();
        if (deviceRef.current === deviceId) setSeverity(data); // drop a late answer for a device that is no longer selected
      }
    } catch (e) {
      // non-critical
    }
  }, [deviceId]);

  const fetchSession = useCallback(async () => {
    if (!deviceId) return;
    try {
      const res = await fetch(`${API_BASE_URL}/session/current?device_id=${deviceId}`);
      if (res.ok) setSession(await res.json());
    } catch (e) {
      // non-critical
    }
  }, [deviceId]);

  const startSession = useCallback(async (label) => {
    if (!deviceId) return;
    setSessionBusy(true);
    setSessionError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/session/start?device_id=${deviceId}&label=${label}`, { method: 'POST' });
      if (!res.ok) {
        const body = await res.text();
        throw new Error(`HTTP ${res.status}: ${body.slice(0, 200)}`);
      }
      setSession(await res.json());
    } catch (e) {
      setSessionError(e.message || 'Failed to start session');
    } finally {
      setSessionBusy(false);
    }
  }, [deviceId]);

  useEffect(() => {
    // Clear stale data immediately on device switch -- otherwise a failed fetch
    // for the newly-selected device would leave the PREVIOUS device's data on
    // screen, which looks like real data for the wrong device.
    setLatest(null);
    setHistory([]);
    setSeverity(null);
    setError(null);
    setSession({ label: 'unlabeled', trial: 0 });
  }, [deviceId]);

  useEffect(() => {
    fetchSession();
  }, [fetchSession]);

  useEffect(() => {
    let latestInterval = null;
    let historyInterval = null;
    let severityInterval = null;

    function startPolling() {
      fetchLatest();
      fetchHistory();
      fetchSeverity();
      // /latest is a single cheap row read -- poll it often for a "live" feel.
      // /history reads up to 30 rows per call -- poll it less often.
      // /severity reads the last 10 rows (FFT per row) -- same pace as /latest so the zone follows the machine.
      latestInterval = setInterval(fetchLatest, 5000);
      historyInterval = setInterval(fetchHistory, 30000);
      severityInterval = setInterval(fetchSeverity, 5000);
    }

    function stopPolling() {
      clearInterval(latestInterval);
      clearInterval(historyInterval);
      clearInterval(severityInterval);
    }

    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') {
        startPolling();
      } else {
        stopPolling();
      }
    }

    if (document.visibilityState === 'visible') startPolling();
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      stopPolling();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [fetchLatest, fetchHistory, fetchSeverity]);

  return { latest, history, severity, session, error, loading, startSession, sessionBusy, sessionError };
}

function Panel({ title, right, children, className = '' }) {
  return (
    <div style={{ background: COLORS.panel, border: `1px solid ${COLORS.border}`, boxShadow: '0 1px 2px rgba(15,23,42,0.04)' }} className={`rounded-lg p-5 ${className}`}>
      <div className="flex items-center justify-between mb-3">
        <div style={{ color: COLORS.textSecondary }} className="text-xs uppercase tracking-wider font-medium">{title}</div>
        {right}
      </div>
      {children}
    </div>
  );
}

// Small hover-triggered info bubble. Plain onMouseEnter/Leave state rather
// than Tailwind's group-hover variant, so it doesn't depend on that variant
// being present in whatever Tailwind build/purge config this project uses --
// matches the rest of the file's habit of inline `style` for anything that
// isn't pure layout.
function InfoTip({ text }) {
  const [show, setShow] = useState(false);
  if (!text) return null;
  return (
    <span
      style={{ position: 'relative', display: 'inline-flex', verticalAlign: 'middle' }}
      onMouseEnter={() => setShow(true)}
      onMouseLeave={() => setShow(false)}
    >
      <Info size={12} style={{ color: COLORS.textSecondary, cursor: 'help' }} />
      {show && (
        <div
          role="tooltip"
          style={{
            position: 'absolute',
            bottom: '140%',
            left: '50%',
            transform: 'translateX(-50%)',
            background: COLORS.textPrimary,
            color: '#FFFFFF',
            fontSize: '11px',
            lineHeight: 1.4,
            padding: '6px 9px',
            borderRadius: '6px',
            maxWidth: '240px',
            width: 'max-content',
            zIndex: 50,
            boxShadow: '0 2px 8px rgba(15,23,42,0.25)',
            fontWeight: 400,
            fontFamily: 'inherit',
          }}
        >
          {text}
        </div>
      )}
    </span>
  );
}

function StatCard({ label, value, unit, tooltip, accent }) {
  return (
    <div style={{ background: COLORS.panelAlt, border: `1px solid ${COLORS.border}` }} className="rounded-lg px-4 py-3">
      <div style={{ color: COLORS.textSecondary }} className="text-xs uppercase tracking-wider mb-1 flex items-center gap-1">
        {label}
        <InfoTip text={tooltip} />
      </div>
      <div style={{ color: accent || COLORS.textPrimary, fontFamily: '"JetBrains Mono", monospace' }} className="text-xl font-semibold">
        {value}<span style={{ color: COLORS.textSecondary }} className="text-xs ml-1">{unit}</span>
      </div>
    </div>
  );
}

function makeTicks(max, count = 5) {
  const m = Number(max) || 0;
  if (m <= 0) return undefined;
  return Array.from({ length: count }, (_, i) => Number(((m * i) / (count - 1)).toFixed(4)));
}

function SpectrumChart({ data, height = 200, maxFreq = 120, maxAmp = '' }) {
  const freqMax = Number(maxFreq) || 120;
  const clippedData = data.filter((p) => p.freq <= freqMax);
  const hasFixedAmp = maxAmp !== '' && !isNaN(Number(maxAmp));
  const yDomain = hasFixedAmp ? [0, Number(maxAmp)] : ['auto', 'auto'];
  const yTicks = hasFixedAmp ? makeTicks(maxAmp) : undefined;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={clippedData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
        <CartesianGrid stroke={COLORS.border} strokeDasharray="2 4" />
        <XAxis dataKey="freq" type="number" domain={[0, freqMax]} allowDataOverflow stroke={COLORS.textSecondary} tick={{ fontSize: 10 }} label={{ value: 'Hz', position: 'insideBottomRight', offset: -2, fill: COLORS.textSecondary, fontSize: 10 }} />
        <YAxis domain={yDomain} ticks={yTicks} tickFormatter={(v) => Number(v).toFixed(4)} allowDataOverflow stroke={COLORS.textSecondary} tick={{ fontSize: 10 }} />
        <Tooltip contentStyle={{ background: COLORS.panel, border: `1px solid ${COLORS.border}`, fontSize: 11 }} labelStyle={{ color: COLORS.textPrimary }} />
        {FAULT_FREQS.map((f) => (
          <ReferenceLine key={f.name} x={f.freq} stroke={f.color} strokeDasharray="3 3" strokeOpacity={0.6}
            label={{ value: f.name, position: 'top', fill: f.color, fontSize: 10 }} />
        ))}
        <Line type="monotone" dataKey="mag" stroke={COLORS.amber} strokeWidth={1.5} dot={false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

// Machine severity card: velocity RMS (mm/s), ISO 10816-1 class I zone, the worst axis decides.
// Uses /severity (power average over the last ~10 batches) so the zone does not flicker next to a boundary;
// falls back to the single-batch value in /latest when /severity is not available.
function SeverityPanel({ severity, latest }) {
  const vel = severity?.velocity || latest?.velocity || null;
  const bounds = vel?.zone_bounds || VEL_DEFAULT_BOUNDS;
  const zone = vel && vel.max != null ? velZone(vel.max, bounds) : null;
  const ts = severity?.timestamp || latest?.timestamp;
  const ageMs = ts ? Date.now() - new Date(ts).getTime() : null;
  const stale = ageMs !== null && ageMs > 15000;
  const mono = { fontFamily: '"JetBrains Mono", monospace' };
  const title = (
    <span className="inline-flex items-center gap-1.5">
      ระดับความรุนแรง · Velocity RMS (ISO 10816-1 Class I)
      <InfoTip text={METRIC_INFO['Velocity RMS']} />
    </span>
  );

  if (!vel || !zone) {
    return (
      <Panel title={title} className="lg:col-span-5">
        <div style={{ color: COLORS.textSecondary }} className="text-sm py-2">
          ยังไม่มีค่า velocity -- ยังไม่มีข้อมูล หรือ backend ยังเป็นเวอร์ชันเก่าที่ไม่มี /severity (deploy main.py ตัวใหม่ก่อน)
        </div>
      </Panel>
    );
  }

  const pct = velBarPercent(vel.max, bounds);
  return (
    <Panel
      title={title}
      className="lg:col-span-5"
      right={stale ? (
        <span style={{ color: COLORS.amber, ...mono }} className="text-xs font-medium">ข้อมูลเก่า {formatDuration(ageMs)}</span>
      ) : null}
    >
      <div style={{ opacity: stale ? 0.45 : 1 }}>
        <div className="flex items-end justify-between gap-6 flex-wrap">
          <div>
            <div style={{ color: zone.color, ...mono }} className="text-4xl font-bold leading-none">
              {Number(vel.max).toFixed(2)}
              <span style={{ color: COLORS.textSecondary }} className="text-sm font-medium ml-2">mm/s RMS</span>
            </div>
            <div className="flex items-center gap-2 mt-2 flex-wrap">
              <span style={{ background: zone.color, color: '#FFFFFF', ...mono }} className="text-xs font-bold px-2 py-0.5 rounded">ZONE {zone.id}</span>
              <span style={{ color: zone.color }} className="text-sm font-semibold">{zone.label}</span>
              <span style={{ color: COLORS.textSecondary }} className="text-xs">{zone.desc}</span>
            </div>
          </div>
          <div className="flex gap-2">
            {CHANNELS.map((ch) => {
              const v = vel[ch.id];
              const z = velZone(v, bounds);
              const isMax = vel.max_axis === ch.id;
              return (
                <div key={ch.id} style={{ background: COLORS.panelAlt, border: `1px solid ${isMax && z ? z.color : COLORS.border}` }} className="rounded-lg px-3 py-2 text-center">
                  <div style={{ color: COLORS.textSecondary }} className="text-xs">{ch.label}</div>
                  <div style={{ color: z ? z.color : COLORS.textSecondary, ...mono }} className="text-base font-semibold">{v != null ? Number(v).toFixed(2) : '--'}</div>
                  <div style={{ color: COLORS.textSecondary, ...mono }} className="text-xs">{z ? `Zone ${z.id}` : '\u00A0'}</div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-4">
          <div style={{ position: 'relative' }}>
            <div style={{ display: 'flex', height: 10, borderRadius: 5, overflow: 'hidden' }}>
              {VEL_ZONES.map((z) => <div key={z.id} style={{ flex: 1, background: z.color, opacity: 0.85 }} />)}
            </div>
            <div style={{ position: 'absolute', left: `${pct}%`, top: -4, width: 3, height: 18, background: COLORS.textPrimary, borderRadius: 2, transform: 'translateX(-1.5px)' }} />
          </div>
          <div style={{ display: 'flex', color: COLORS.textSecondary, fontSize: 11, ...mono }} className="mt-1.5">
            <div style={{ flex: 1 }}>A &lt; {bounds[0]}</div>
            <div style={{ flex: 1 }}>B {bounds[0]}-{bounds[1]}</div>
            <div style={{ flex: 1 }}>C {bounds[1]}-{bounds[2]}</div>
            <div style={{ flex: 1 }}>D &gt; {bounds[2]}</div>
          </div>
        </div>

        <div style={{ color: COLORS.textSecondary }} className="text-xs mt-3">
          ตัดสินจากแกนที่สูงสุด ({vel.max_axis ? vel.max_axis.toUpperCase() : '--'})
          {severity ? ` · เฉลี่ยกำลัง ${severity.n_used} batch ≈ ${severity.window_s} วินาที` : ' · batch เดียว (1 วินาที)'}
          {' '}· ย่านที่คำนวณ {vel.band_hz?.[0]}-{vel.band_hz?.[1]} Hz (ISO กำหนด 10-1000 Hz)
        </div>
      </div>
    </Panel>
  );
}

function OverviewPage({ latest, history, severity, session, startSession, sessionBusy, sessionError }) {
  const rmsTrendData = history.map((h, i) => ({ i, rms_x: h.rms_x, rms_y: h.rms_y, rms_z: h.rms_z }));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
      <SeverityPanel severity={severity} latest={latest} />

      <Panel title="การบันทึกเซสชัน" className="lg:col-span-5">
        <div className="flex items-center justify-between flex-wrap gap-3 mb-3">
          <div>
            <span style={{ color: COLORS.textSecondary }} className="text-sm">กำลังบันทึกด้วย label </span>
            <span style={{ color: session.label === 'unlabeled' ? COLORS.red : COLORS.amber, fontFamily: '"JetBrains Mono", monospace' }} className="text-sm font-bold uppercase">
              {session.label}
            </span>
            {session.trial > 0 && (
              <span style={{ color: COLORS.textSecondary, fontFamily: '"JetBrains Mono", monospace' }} className="text-sm"> · trial {session.trial}</span>
            )}
          </div>
        </div>

        {sessionError && (
          <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: COLORS.red }} className="rounded-lg p-3 mb-3 text-xs break-words">
            เริ่ม session ไม่สำเร็จ: {sessionError}
          </div>
        )}

        <div style={{ color: COLORS.textSecondary }} className="text-xs uppercase tracking-wider mb-1.5">สภาวะที่ทราบแน่ชัด (เก็บข้อมูลสำหรับเทรนโมเดล)</div>
        <div className="flex gap-2 flex-wrap mb-3">
          {TRAINING_LABELS.map((l) => (
            <button
              key={l}
              disabled={sessionBusy}
              onClick={() => startSession(l)}
              style={{
                background: session.label === l ? COLORS.amber : COLORS.panelAlt,
                color: session.label === l ? '#FFFFFF' : COLORS.textPrimary,
                border: `1px solid ${session.label === l ? COLORS.amber : COLORS.border}`,
                opacity: sessionBusy ? 0.5 : 1,
              }}
              className="text-xs px-3 py-1.5 rounded uppercase font-medium"
            >
              Start {l}
            </button>
          ))}
        </div>

        <div style={{ color: COLORS.textSecondary }} className="text-xs uppercase tracking-wider mb-1.5">ใช้งานจริง (ไม่ทราบสภาวะ -- ให้ดูที่แท็บ AI Prediction แทน)</div>
        <button
          disabled={sessionBusy}
          onClick={() => startSession('monitoring')}
          style={{
            background: session.label === 'monitoring' ? COLORS.cyan : COLORS.panelAlt,
            color: session.label === 'monitoring' ? '#FFFFFF' : COLORS.textPrimary,
            border: `1px solid ${session.label === 'monitoring' ? COLORS.cyan : COLORS.border}`,
            opacity: sessionBusy ? 0.5 : 1,
          }}
          className="text-xs px-3 py-1.5 rounded uppercase font-medium"
        >
          Start Monitoring (ไม่ทราบสถานะ)
        </button>

        <div style={{ color: COLORS.textSecondary }} className="text-xs mt-3">
          กดปุ่ม "สภาวะที่ทราบแน่ชัด" เฉพาะตอนที่รู้คำตอบจริงแน่นอน (เช่น หลังติดตั้งตลับลูกปืนที่เสียโดยรู้ชนิดความเสียหายแล้ว) ถ้าไม่แน่ใจให้กด "Start Monitoring" แทน -- ป้องกันไม่ให้ข้อมูลสถานะที่ไม่ทราบจริงถูกติด label ผิดเป็น label การเทรนล่าสุดที่เคยเลือกไว้โดยไม่ตั้งใจ
        </div>
      </Panel>

      <Panel title="ค่าที่อ่านได้จากเซนเซอร์" className="lg:col-span-3">
        <div className="grid grid-cols-3 gap-2">
          {CHANNELS.map((ch) => {
            const val = latest?.[ch.id]?.rms;
            return (
              <StatCard key={ch.id} label={`${ch.label} RMS`} value={val != null ? val.toFixed(3) : '--'} unit="g" />
            );
          })}
        </div>
        <div style={{ color: COLORS.textSecondary }} className="text-xs mt-3">
          การจัดวางนี้รองรับช่องสัญญาณเพิ่มเติมได้ (เช่น อุณหภูมิ, กระแสไฟฟ้า) เมื่อมีเซนเซอร์ใหม่เพิ่มเข้ามา -- แค่เพิ่มการ์ดใบเดียว ไม่ต้องออกแบบหน้าใหม่เลย
        </div>
      </Panel>

      <Panel title="จำแนกความผิดปกติ" className="lg:col-span-2">
        <div style={{ color: COLORS.textSecondary }} className="text-sm py-4 text-center">
          ยังไม่ได้เทรนโมเดล ส่วนนี้จะแสดงผลเป็น Normal / BPFO / BPFI / FTF / BSF หลังจากเพิ่มโมเดล Random Forest แล้ว
        </div>
      </Panel>

      <Panel title="ข้อมูลสำคัญ" className="lg:col-span-3">
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div className="flex justify-between"><span style={{ color: COLORS.textSecondary }}>ตลับลูกปืน</span><span>6201</span></div>
          <div className="flex justify-between"><span style={{ color: COLORS.textSecondary }}>จุดติดตั้ง</span><span>เรือนลูกปืนด้าน DE</span></div>
          <div className="flex justify-between"><span style={{ color: COLORS.textSecondary }}>ความเร็วรอบ</span><span style={{ fontFamily: '"JetBrains Mono", monospace' }}>1500 RPM</span></div>
          <div className="flex justify-between"><span style={{ color: COLORS.textSecondary }}>อัตราการสุ่มตัวอย่าง</span><span style={{ fontFamily: '"JetBrains Mono", monospace' }}>{latest?.sample_rate ?? '--'} Hz</span></div>
          <div className="flex justify-between col-span-2"><span style={{ color: COLORS.textSecondary }}>ข้อมูลล่าสุด</span><span style={{ fontFamily: '"JetBrains Mono", monospace' }}>{latest?.timestamp ? new Date(latest.timestamp).toLocaleString() : '--'}</span></div>
        </div>
      </Panel>

      <Panel title="แนวโน้ม RMS" className="lg:col-span-2">
        <ResponsiveContainer width="100%" height={140}>
          <LineChart data={rmsTrendData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
            <CartesianGrid stroke={COLORS.border} strokeDasharray="2 4" />
            <XAxis dataKey="i" stroke={COLORS.textSecondary} tick={false} />
            <YAxis stroke={COLORS.textSecondary} tick={{ fontSize: 10 }} />
            <Tooltip contentStyle={{ background: COLORS.panel, border: `1px solid ${COLORS.border}`, fontSize: 11 }} />
            <Line type="monotone" dataKey="rms_x" stroke={COLORS.green} strokeWidth={2} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </Panel>
    </div>
  );
}

function SignalAnalysisPage({ latest, deviceId }) {
  const [axis, setAxis] = useState('x');
  const [maxFreq, setMaxFreq] = useState(120);
  const [maxAmp, setMaxAmp] = useState(''); // empty = auto-scale
  const [averaged, setAveraged] = useState(false);
  const [avgN, setAvgN] = useState(5);
  const [averagedLatest, setAveragedLatest] = useState(null);

  useEffect(() => {
    if (!averaged || !deviceId) return;
    let cancelled = false;
    async function fetchAveraged() {
      try {
        const res = await fetch(`${API_BASE_URL}/latest/averaged?device_id=${deviceId}&n=${avgN}`);
        if (res.ok && !cancelled) setAveragedLatest(await res.json());
      } catch (e) {
        // non-critical -- keep showing the last good averaged spectrum
      }
    }
    fetchAveraged();
    const interval = setInterval(fetchAveraged, 5000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [averaged, avgN, deviceId]);

  // axisData stays tied to the single latest reading -- raw waveform and the
  // RMS/crest/kurtosis stat cards below are deliberately NOT averaged, only
  // the spectrum is (see spectrumSource). Keeps "what you're looking at"
  // unambiguous: one live snapshot plus one smoothed view of recent history.
  const axisData = latest?.[axis];
  const spectrumSource = (averaged && averagedLatest) ? averagedLatest[axis] : axisData;
  const spectrum = zipSpectrum(spectrumSource?.spectrum_freqs, spectrumSource?.spectrum_mag);
  const waveform = zipWaveform(axisData?.raw, latest?.sample_rate || 500);
  const waveformDuration = waveform.length > 0 ? waveform[waveform.length - 1].t : 1;
  // Velocity RMS (mm/s) of the SAME single batch the waveform / RMS / Crest / Kurtosis cards show (backend: latest.velocity).
  const velBounds = latest?.velocity?.zone_bounds || VEL_DEFAULT_BOUNDS;
  const velAxis = latest?.velocity?.[axis];
  const velZoneObj = velAxis != null ? velZone(velAxis, velBounds) : null;

  const inputStyle = {
    background: COLORS.panelAlt,
    border: `1px solid ${COLORS.border}`,
    color: COLORS.textPrimary,
    fontFamily: '"JetBrains Mono", monospace',
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-1">
        {CHANNELS.map((ch) => (
          <button key={ch.id} onClick={() => setAxis(ch.id)}
            style={{
              background: axis === ch.id ? COLORS.amber : 'transparent',
              color: axis === ch.id ? '#FFFFFF' : COLORS.textSecondary,
              border: `1px solid ${axis === ch.id ? COLORS.amber : COLORS.border}`,
              fontFamily: '"JetBrains Mono", monospace',
            }}
            className="text-xs px-3 py-1 rounded"
          >
            {ch.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <Panel title={`รูปคลื่นสัญญาณ - ${axis.toUpperCase()}`} className="lg:col-span-3">
          <ResponsiveContainer width="100%" height={160}>
            <LineChart data={waveform} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
              <CartesianGrid stroke={COLORS.border} strokeDasharray="2 4" />
              <XAxis dataKey="t" type="number" domain={[0, waveformDuration]} ticks={makeTicks(waveformDuration, 6)} tickFormatter={(v) => v.toFixed(2)} allowDataOverflow stroke={COLORS.textSecondary} tick={{ fontSize: 10 }} label={{ value: 'วิ', position: 'insideBottomRight', offset: -2, fill: COLORS.textSecondary, fontSize: 10 }} />
              <YAxis stroke={COLORS.textSecondary} tick={{ fontSize: 10 }} />
              <Tooltip contentStyle={{ background: COLORS.panel, border: `1px solid ${COLORS.border}`, fontSize: 11 }} />
              <Line type="monotone" dataKey="v" stroke={COLORS.cyan} strokeWidth={1} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </Panel>

        <Panel title="ข้อมูลสัญญาณ">
          <div className="space-y-2 text-sm">
            <div className="flex justify-between"><span style={{ color: COLORS.textSecondary }}>อัตราการสุ่มตัวอย่าง</span><span style={{ fontFamily: '"JetBrains Mono", monospace' }}>{latest?.sample_rate ?? '--'} Hz</span></div>
            <div className="flex justify-between"><span style={{ color: COLORS.textSecondary }}>Window</span><span>Hanning</span></div>
            <div className="flex justify-between"><span style={{ color: COLORS.textSecondary }}>เซนเซอร์</span><span>ADXL345</span></div>
            <div className="flex justify-between"><span style={{ color: COLORS.textSecondary }}>แกน</span><span>{axis.toUpperCase()}</span></div>
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <Panel
          title={`สเปกตรัม FFT - ${axis.toUpperCase()}`}
          className="lg:col-span-3"
          right={
            <div className="flex items-center gap-3 text-xs">
              {deviceId && (
                <label className="flex items-center gap-1.5" style={{ color: COLORS.textSecondary }}>
                  <input type="checkbox" checked={averaged} onChange={(e) => setAveraged(e.target.checked)} />
                  เฉลี่ย
                  <input type="number" min="1" value={avgN} disabled={!averaged}
                    onChange={(e) => setAvgN(Math.max(1, Number(e.target.value) || 1))}
                    style={inputStyle} className="w-10 rounded px-1 py-0.5" />
                  ค่าล่าสุด
                </label>
              )}
              <label className="flex items-center gap-1.5" style={{ color: COLORS.textSecondary }}>
                Hz สูงสุด
                <input type="number" value={maxFreq} onChange={(e) => setMaxFreq(e.target.value)}
                  style={inputStyle} className="w-16 rounded px-1.5 py-0.5" />
              </label>
              <label className="flex items-center gap-1.5" style={{ color: COLORS.textSecondary }}>
                แอมพลิจูดสูงสุด
                <input type="number" value={maxAmp} onChange={(e) => setMaxAmp(e.target.value)}
                  placeholder="อัตโนมัติ" style={inputStyle} className="w-16 rounded px-1.5 py-0.5" />
              </label>
            </div>
          }
        >
          <SpectrumChart data={spectrum} maxFreq={maxFreq} maxAmp={maxAmp} />
          <div className="flex gap-4 mt-1 flex-wrap items-center">
            <div className="flex items-center gap-1.5"><span style={{ background: COLORS.cyan }} className="w-2 h-2 rounded-full inline-block" /><span style={{ color: COLORS.textSecondary }} className="text-xs">ฮาร์มอนิกของความเร็วรอบ</span></div>
            <div className="flex items-center gap-1.5"><span style={{ background: COLORS.red }} className="w-2 h-2 rounded-full inline-block" /><span style={{ color: COLORS.textSecondary }} className="text-xs">ความถี่ความเสียหายของตลับลูกปืน</span></div>
            {averaged && (
              <span style={{ color: COLORS.textSecondary }} className="text-xs">
                เฉลี่ยจากข้อมูล {spectrumSource?.averaged_over ?? '--'} ค่า
              </span>
            )}
          </div>
        </Panel>

        <Panel title="ค่าที่จุด Marker">
          <div className="space-y-1.5 text-xs">
            {FAULT_FREQS.map((f) => (
              <div key={f.name} className="flex justify-between items-center">
                <span className="flex items-center gap-1.5">
                  <span style={{ background: f.color }} className="w-1.5 h-1.5 rounded-full inline-block" />
                  <span style={{ color: COLORS.textPrimary }}>{f.name}</span>
                  <InfoTip text={METRIC_INFO[f.name]} />
                </span>
                <span style={{ color: COLORS.textSecondary, fontFamily: '"JetBrains Mono", monospace' }}>{f.freq}Hz</span>
                <span style={{ color: COLORS.textPrimary, fontFamily: '"JetBrains Mono", monospace' }}>{getAmplitudeAt(spectrum, f.freq).toFixed(4)}</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="RMS" value={axisData?.rms != null ? axisData.rms.toFixed(3) : '--'} unit="g" tooltip={METRIC_INFO['RMS']} />
        <StatCard label="Crest Factor" value={axisData?.crest_factor != null ? axisData.crest_factor.toFixed(2) : '--'} unit="" tooltip={METRIC_INFO['Crest Factor']} />
        <StatCard label="Kurtosis" value={axisData?.kurtosis != null ? axisData.kurtosis.toFixed(2) : '--'} unit="" tooltip={METRIC_INFO['Kurtosis']} />
        <StatCard label="Velocity RMS" value={velAxis != null ? velAxis.toFixed(2) : '--'} unit={velZoneObj ? `mm/s · Zone ${velZoneObj.id}` : 'mm/s'} tooltip={METRIC_INFO['Velocity RMS']} accent={velZoneObj?.color} />
      </div>
    </div>
  );
}

// ================================================================================================================
// AI Prediction page -- DROP-IN for the placeholder `function PredictionPage() { ... }` in App.jsx.
//   1. Delete the old PredictionPage (the "Model not trained yet." panel) and paste this whole file in its place.
//   2. Nothing else changes: it uses only what App.jsx already has (React hooks, recharts LineChart / Line / XAxis /
//      YAxis / CartesianGrid / Tooltip / ReferenceLine / ResponsiveContainer, Panel, COLORS, API_BASE_URL), and the
//      page list already passes `deviceId` to every page (`{ id: 'prediction', ..., Component: PredictionPage }`).
// Backend: GET /predict?device_id=..&n=6 and GET /predict/model (backend/ml_service.py).
// ================================================================================================================
const AI_POLL_MS = 5000;
const AI_WINDOWS = 6; // 6 non-overlapping windows of 5 s = the newest 30 s
const AI_CLASSES = ['normal', 'bpfi', 'bpfo', 'bsf', 'ftf'];
const AI_STATE = {
  normal: { label: 'NORMAL', color: COLORS.green },
  watch: { label: 'WATCH', color: COLORS.amber },
  alarm: { label: 'ALARM', color: COLORS.red },
};
const aiTime = (iso) => (iso ? new Date(iso).toLocaleTimeString([], { hour12: false }) : '-');
const aiMono = { fontFamily: '"JetBrains Mono", monospace' };

function useAiPrediction(deviceId) {
  const [data, setData] = useState(null);
  const [info, setInfo] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    setData(null);
    setError(null);
    if (!deviceId) return undefined;
    let cancelled = false;
    const ctrl = new AbortController();

    async function load() {
      try {
        const res = await fetch(`${API_BASE_URL}/predict?device_id=${encodeURIComponent(deviceId)}&n=${AI_WINDOWS}`, { signal: ctrl.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = await res.json();
        if (!cancelled) {
          setData(body);
          setError(null);
        }
      } catch (e) {
        if (!cancelled && e.name !== 'AbortError') setError(e.message || 'request failed');
      }
    }

    async function loadInfo() {
      try {
        const res = await fetch(`${API_BASE_URL}/predict/model`, { signal: ctrl.signal });
        if (res.ok && !cancelled) setInfo(await res.json());
      } catch (e) {
        /* the page works without the model card */
      }
    }

    load();
    loadInfo();
    const timer = setInterval(() => {
      if (!document.hidden) load();
    }, AI_POLL_MS);
    return () => {
      cancelled = true;
      ctrl.abort();
      clearInterval(timer);
    };
  }, [deviceId]);

  return { data, info, error };
}

function AiChip({ color, children, title }) {
  return (
    <span title={title} style={{ background: `${color}1A`, color, border: `1px solid ${color}55` }} className="inline-block rounded px-2 py-0.5 text-xs font-semibold tracking-wide">
      {children}
    </span>
  );
}

function AiNote({ color, title, children }) {
  return (
    <div style={{ border: `1px solid ${color}66`, background: `${color}12`, color: COLORS.textPrimary }} className="rounded-lg px-4 py-3 text-xs leading-relaxed">
      {title && <div style={{ color }} className="font-semibold mb-0.5">{title}</div>}
      {children}
    </div>
  );
}

function AiProbBars({ proba }) {
  const entries = AI_CLASSES.filter((c) => c in proba).map((c) => [c, proba[c]]);
  return (
    <div className="space-y-1.5">
      {entries.map(([c, p]) => (
        <div key={c} className="flex items-center gap-2 text-xs">
          <div style={{ width: 52, color: COLORS.textSecondary }} className="uppercase">{c}</div>
          <div style={{ background: COLORS.panelAlt, border: `1px solid ${COLORS.border}`, height: 12 }} className="flex-1 rounded overflow-hidden">
            <div style={{ width: `${Math.round(p * 100)}%`, height: '100%', background: c === 'normal' ? COLORS.green : COLORS.red }} />
          </div>
          <div style={{ width: 40, textAlign: 'right', color: COLORS.textPrimary, ...aiMono }}>{(p * 100).toFixed(0)}%</div>
        </div>
      ))}
    </div>
  );
}

function AiWindowStrip({ windows }) {
  return (
    <div className="flex gap-2 flex-wrap">
      {windows.map((w, i) => {
        const st = AI_STATE[w.state] || AI_STATE.normal;
        return (
          <div
            key={w.t_end || i}
            title={`${aiTime(w.t_end)}  detector ${w.detector ? w.detector.score : '-'}${w.detector && w.detector.flag ? ' (flag)' : ''}, classifier ${w.classifier ? w.classifier.label : '-'}`}
            style={{ border: `1px solid ${st.color}`, background: `${st.color}1A`, minWidth: 64 }}
            className="rounded px-2 py-1 text-center"
          >
            <div style={{ color: st.color }} className="text-xs font-semibold">{w.suspected_type ? w.suspected_type.toUpperCase() : 'OK'}</div>
            <div style={{ color: COLORS.textSecondary, fontSize: 10, ...aiMono }}>{aiTime(w.t_end)}</div>
          </div>
        );
      })}
    </div>
  );
}

function AiScoreChart({ windows, threshold }) {
  const pts = windows.filter((w) => w.detector).map((w) => ({ t: aiTime(w.t_end), score: w.detector.score }));
  if (pts.length < 2) return null;
  return (
    <div style={{ height: 140 }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={pts} margin={{ top: 6, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={COLORS.border} strokeDasharray="3 3" />
          <XAxis dataKey="t" tick={{ fontSize: 10, fill: COLORS.textSecondary }} />
          <YAxis domain={['auto', 'auto']} width={40} tick={{ fontSize: 10, fill: COLORS.textSecondary }} />
          <Tooltip />
          {threshold != null && (
            <ReferenceLine y={threshold} stroke={COLORS.red} strokeDasharray="4 4" label={{ value: 'threshold', fontSize: 10, fill: COLORS.red, position: 'insideTopRight' }} />
          )}
          <Line type="monotone" dataKey="score" stroke={COLORS.cyan} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function AiModelInfo({ info }) {
  if (!info) return null;
  const card = info.card || {};
  const loaded = info.loaded || {};
  const errs = Object.entries(info.errors || {});
  return (
    <details style={{ border: `1px solid ${COLORS.border}`, background: COLORS.panelAlt }} className="rounded-lg px-4 py-3">
      <summary style={{ color: COLORS.textPrimary }} className="text-sm font-medium cursor-pointer">Model info and validation status</summary>
      <div style={{ color: COLORS.textPrimary }} className="mt-3 space-y-3 text-xs leading-relaxed">
        {card.trained && <div><b>Trained:</b> {card.trained}</div>}
        {(card.data || []).length > 0 && (
          <div>
            <b>Training data</b>
            <ul className="list-disc ml-5 mt-1 space-y-0.5">{card.data.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
        )}
        {card.models && (
          <div>
            <b>Models</b>
            <ul className="list-disc ml-5 mt-1 space-y-0.5">
              {Object.entries(card.models).map(([k, v]) => <li key={k}><span className="uppercase">{k}</span>: {v}</li>)}
            </ul>
          </div>
        )}
        {(card.evidence || []).length > 0 && (
          <div>
            <b>What has been measured</b>
            <div className="overflow-x-auto mt-1">
              <table className="w-full text-left" style={{ borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ color: COLORS.textSecondary }}>
                    <th className="py-1 pr-3 font-medium">Test</th>
                    <th className="py-1 pr-3 font-medium">Result</th>
                    <th className="py-1 font-medium">What it shows</th>
                  </tr>
                </thead>
                <tbody>
                  {card.evidence.map((e) => (
                    <tr key={e.test} style={{ borderTop: `1px solid ${COLORS.border}`, verticalAlign: 'top' }}>
                      <td className="py-1.5 pr-3">{e.test}</td>
                      <td className="py-1.5 pr-3">{e.result}</td>
                      <td style={{ color: COLORS.textSecondary }} className="py-1.5">{e.meaning}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {(card.limits || []).length > 0 && (
          <div>
            <b>Limits</b>
            <ul className="list-disc ml-5 mt-1 space-y-0.5">{card.limits.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
        )}
        <div style={{ color: COLORS.textSecondary }}>
          Loaded: {Object.keys(loaded).length ? Object.entries(loaded).map(([k, v]) => `${k} ${v.file} (${v.feature_set || '?'}, ${v.n_features} features)`).join(' · ') : 'none'}
          {info.runtime && info.runtime['scikit-learn'] ? ` · scikit-learn ${info.runtime['scikit-learn']}` : ''}
        </div>
        {errs.length > 0 && <div style={{ color: COLORS.red }}>{errs.map(([k, v]) => `${k}: ${v}`).join(' | ')}</div>}
      </div>
    </details>
  );
}

function PredictionView({ data, info, error, deviceId }) {
  let body;
  if (!deviceId) {
    body = <div style={{ color: COLORS.textSecondary }} className="text-sm text-center py-12">Select a device first.</div>;
  } else if (!data) {
    body = (
      <div style={{ color: error ? COLORS.red : COLORS.textSecondary }} className="text-sm text-center py-12">
        {error ? `Cannot reach the backend (${error}). Retrying every ${AI_POLL_MS / 1000} s.` : 'Loading prediction...'}
      </div>
    );
  } else if (data.status !== 'ok') {
    body = (
      <div className="space-y-3">
        <AiNote color={data.status === 'model_unavailable' ? COLORS.red : COLORS.amber} title={`No prediction: ${data.status.replace(/_/g, ' ')}`}>
          {data.message}
          {data.status === 'model_unavailable' && (
            <div className="mt-1">
              Copy <code>detector_iforest.joblib</code> and <code>classifier_rf.joblib</code> (from the training run, <code>ml_out/models/</code>) into <code>backend/models/</code> and redeploy.
              {data.errors && <div style={aiMono} className="mt-1">{Object.entries(data.errors).map(([k, v]) => `${k}: ${v}`).join(' | ')}</div>}
            </div>
          )}
        </AiNote>
      </div>
    );
  } else {
    const s = data.summary;
    const st = AI_STATE[s.state] || AI_STATE.normal;
    const valid = data.valid;
    const color = valid ? st.color : COLORS.textSecondary;
    const win = data.window || {};
    const last = data.windows[data.windows.length - 1];
    const chain = data.chain || {};
    const card = (info && info.card) || {};
    body = (
      <div className="space-y-4">
        {chain.match === false && (
          <AiNote color={COLORS.red} title="Predictions are NOT valid: the live firmware samples differently from the training data">
            <div>Trained on: {chain.training_text || chain.training} &middot; live (SERVING_CHAIN={chain.serving}): {chain.serving_text || chain.serving}</div>
            {card.chain_warning && <div style={{ color: COLORS.textSecondary }} className="mt-1">{card.chain_warning}</div>}
          </AiNote>
        )}

        <div style={{ border: `1px solid ${color}`, background: `${color}14` }} className="rounded-lg px-5 py-4 flex items-center justify-between flex-wrap gap-3">
          <div>
            <div style={{ color }} className="text-2xl font-semibold tracking-wide">
              {st.label}{s.state !== 'normal' && s.suspected_type ? ` \u00b7 ${s.suspected_type.toUpperCase()}` : ''}
            </div>
            <div style={{ color: COLORS.textSecondary }} className="text-xs mt-1">
              {s.counts.alarm} alarm / {s.counts.watch} watch / {s.counts.normal} normal of the last {s.n_windows} windows ({win.win_s} s each).
              ALARM = detector and classifier both flag a fault; WATCH = only one of them does.
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {!valid && <AiChip color={COLORS.red}>NOT VALID</AiChip>}
            {win.labels && win.labels.length > 0 && <AiChip color={COLORS.cyan} title="Session label stored with these batches (what the operator declared, not a model output)">DB label: {win.labels.join(', ')}</AiChip>}
          </div>
        </div>

        <AiNote color={COLORS.amber}>
          The classifier was trained on <b>synthetic</b> faults only and has not been validated on a real ADXL345 fault. A hit on an injected signal checks the pipeline, not detection of real damage.
        </AiNote>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div style={{ background: COLORS.panelAlt, border: `1px solid ${COLORS.border}` }} className="rounded-lg px-4 py-3">
            <div style={{ color: COLORS.textSecondary }} className="text-xs uppercase tracking-wider mb-2">Detector &middot; IsolationForest (healthy only)</div>
            {last && last.detector ? (
              <>
                <div className="flex items-baseline gap-3">
                  <div style={{ color: COLORS.textPrimary, ...aiMono }} className="text-xl font-semibold">{last.detector.score.toFixed(3)}</div>
                  <div style={{ color: COLORS.textSecondary }} className="text-xs">threshold {data.detector ? data.detector.threshold.toFixed(3) : '-'}</div>
                  <AiChip color={last.detector.flag ? COLORS.red : COLORS.green}>{last.detector.flag ? 'UNUSUAL' : 'USUAL'}</AiChip>
                </div>
                <div style={{ color: COLORS.textSecondary }} className="text-xs mt-2">Score of the newest window; higher = less like the healthy windows it was fitted on. It cannot name a fault type.</div>
              </>
            ) : <div style={{ color: COLORS.textSecondary }} className="text-xs">Detector model not loaded.</div>}
          </div>
          <div style={{ background: COLORS.panelAlt, border: `1px solid ${COLORS.border}` }} className="rounded-lg px-4 py-3">
            <div style={{ color: COLORS.textSecondary }} className="text-xs uppercase tracking-wider mb-2">Classifier &middot; RandomForest (synthetic faults)</div>
            {last && last.classifier ? (
              <>
                <div className="flex items-baseline gap-3 mb-2">
                  <div style={{ color: last.classifier.label === 'normal' ? COLORS.green : COLORS.red, ...aiMono }} className="text-xl font-semibold uppercase">{last.classifier.label}</div>
                  <div style={{ color: COLORS.textSecondary }} className="text-xs">confidence {(last.classifier.confidence * 100).toFixed(0)}%</div>
                </div>
                <AiProbBars proba={last.classifier.proba} />
              </>
            ) : <div style={{ color: COLORS.textSecondary }} className="text-xs">Classifier model not loaded.</div>}
          </div>
        </div>

        <div>
          <div style={{ color: COLORS.textSecondary }} className="text-xs uppercase tracking-wider mb-2">Windows, oldest to newest</div>
          <AiWindowStrip windows={data.windows} />
        </div>
        <AiScoreChart windows={data.windows} threshold={data.detector ? data.detector.threshold : null} />

        <div style={{ color: COLORS.textSecondary, ...aiMono }} className="text-xs">
          newest window ends {aiTime(last && last.t_end)} &middot; {win.samples} samples at {win.fs} Hz &middot; {win.batches_used} batches in the unbroken run
          {win.break_reason ? ` (older data skipped: ${win.break_reason})` : ''}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Panel title="AI Prediction" right={<span style={{ color: COLORS.textSecondary }} className="text-xs">{deviceId || ''}{error && data ? ' \u00b7 connection problem, showing the last result' : ''}</span>}>
        {body}
      </Panel>
      {/* <AiModelInfo info={info} /> */}
    </div>
  );
}

function PredictionPage({ deviceId }) {
  const { data, info, error } = useAiPrediction(deviceId);
  return <PredictionView data={data} info={info} error={error} deviceId={deviceId} />;
}
function TrendPage({ history }) {
  // Velocity RMS (mm/s) per stored batch, worst axis -- the ISO 10816-1 class I severity number. Bounds as in
  // main.py VEL_ZONE_BOUNDS (history rows carry only the numbers; the zone letter is vel_zone).
  const bounds = VEL_DEFAULT_BOUNDS;
  const velData = history.map((h, i) => ({ i, v: h.vel_max }));
  const velVals = velData.map((d) => d.v).filter((v) => v != null);
  const hasVel = velVals.length > 0;
  const velRms = hasVel ? Math.sqrt(velVals.reduce((a, v) => a + v * v, 0) / velVals.length) : null;
  const velMax = hasVel ? Math.max(...velVals) : null;
  const velMin = hasVel ? Math.min(...velVals) : null;
  const yMax = Math.ceil(Math.max(bounds[2] * 1.25, (velMax || 0) * 1.1) * 2) / 2; // round up to 0.5 -> clean axis ticks
  const zoneAreas = [[0, bounds[0]], [bounds[0], bounds[1]], [bounds[1], bounds[2]], [bounds[2], yMax]];
  const fmt = (v) => (v != null ? v.toFixed(2) : '--');
  const accent = (v) => velZone(v, bounds)?.color;

  const values = history.map((h) => h.rms_x).filter((v) => v != null);
  const avg = values.length ? (values.reduce((a, b) => a + b, 0) / values.length).toFixed(3) : '--';
  const max = values.length ? Math.max(...values).toFixed(3) : '--';
  const min = values.length ? Math.min(...values).toFixed(3) : '--';
  const chartData = history.map((h, i) => ({ i, rms_x: h.rms_x }));

  return (
    <div className="space-y-4">
      <Panel title={<span className="inline-flex items-center gap-1.5">แนวโน้ม Velocity RMS (mm/s) · แกนที่สูงสุด · ISO 10816-1 Class I<InfoTip text={METRIC_INFO['Velocity RMS']} /></span>}>
        {!hasVel ? (
          <div style={{ color: COLORS.textSecondary }} className="text-sm py-8 text-center">
            ยังไม่มีค่า velocity -- ยังไม่มีข้อมูล หรือ backend ยังเป็นเวอร์ชันเก่า (deploy main.py ตัวใหม่ก่อน)
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={velData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
              {zoneAreas.map(([lo, hi], k) => (
                <ReferenceArea key={VEL_ZONES[k].id} y1={lo} y2={hi} fill={VEL_ZONES[k].color} fillOpacity={0.1} stroke="none" />
              ))}
              <CartesianGrid stroke={COLORS.border} strokeDasharray="2 4" />
              <XAxis dataKey="i" stroke={COLORS.textSecondary} tick={{ fontSize: 10 }} />
              <YAxis domain={[0, yMax]} allowDataOverflow tickFormatter={(v) => Number(v).toFixed(1)} stroke={COLORS.textSecondary} tick={{ fontSize: 10 }} />
              <Tooltip formatter={(v) => [v != null ? `${Number(v).toFixed(2)} mm/s` : '--', 'Velocity RMS']} contentStyle={{ background: COLORS.panel, border: `1px solid ${COLORS.border}`, fontSize: 11 }} />
              {bounds.map((b, k) => (
                <ReferenceLine key={VEL_ZONES[k + 1].id} y={b} stroke={VEL_ZONES[k + 1].color} strokeDasharray="3 3" strokeOpacity={0.8}
                  label={{ value: `${VEL_ZONES[k].id}/${VEL_ZONES[k + 1].id}  ${b}`, position: 'insideTopRight', fill: VEL_ZONES[k + 1].color, fontSize: 10 }} />
              ))}
              <Line type="monotone" dataKey="v" stroke={COLORS.textPrimary} strokeWidth={2} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </Panel>

      <div className="grid grid-cols-3 gap-4">
        <StatCard label="ค่าเฉลี่ย (RMS)" value={fmt(velRms)} unit="mm/s" accent={accent(velRms)} />
        <StatCard label="ค่าสูงสุด" value={fmt(velMax)} unit="mm/s" accent={accent(velMax)} />
        <StatCard label="ค่าต่ำสุด" value={fmt(velMin)} unit="mm/s" accent={accent(velMin)} />
      </div>

      <Panel title="แนวโน้ม RMS (แกน X)">
        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
            <CartesianGrid stroke={COLORS.border} strokeDasharray="2 4" />
            <XAxis dataKey="i" stroke={COLORS.textSecondary} tick={{ fontSize: 10 }} />
            <YAxis stroke={COLORS.textSecondary} tick={{ fontSize: 10 }} />
            <Tooltip contentStyle={{ background: COLORS.panel, border: `1px solid ${COLORS.border}`, fontSize: 11 }} />
            <Line type="monotone" dataKey="rms_x" stroke={COLORS.green} strokeWidth={2} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </Panel>

      <div className="grid grid-cols-3 gap-4">
        <StatCard label="ค่าเฉลี่ย" value={avg} unit="g" />
        <StatCard label="ค่าสูงสุด" value={max} unit="g" />
        <StatCard label="ค่าต่ำสุด" value={min} unit="g" />
      </div>
    </div>
  );
}

function formatThaiDate(isoDate) {
  return new Date(isoDate).toLocaleDateString('th-TH-u-ca-buddhist', { day: 'numeric', month: 'short', year: 'numeric' });
}

function HistoryPage() {
  const devices = useDeviceList(); // same hook the device selector in the header uses
  const [days, setDays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [deviceFilter, setDeviceFilter] = useState('');
  const [labelFilter, setLabelFilter] = useState('');
  const [selected, setSelected] = useState(null); // { device_id, label, trial }
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (deviceFilter) params.set('device_id', deviceFilter);
    if (labelFilter) params.set('label', labelFilter);
    fetch(`${API_BASE_URL}/sessions?${params.toString()}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => { if (!cancelled) setDays(data.days || []); })
      .catch((e) => { if (!cancelled) setError(e.message || 'Could not reach backend'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [deviceFilter, labelFilter]);

  const openSession = (s) => {
    setSelected(s);
    setDetail(null);
    setDetailError(null);
    setDetailLoading(true);
    const params = new URLSearchParams({ device_id: s.device_id, label: s.label, trial: s.trial });
    fetch(`${API_BASE_URL}/sessions/detail?${params.toString()}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => setDetail(data))
      .catch((e) => setDetailError(e.message || 'Could not reach backend'))
      .finally(() => setDetailLoading(false));
  };

  const selectStyle = {
    background: COLORS.panelAlt,
    border: `1px solid ${COLORS.border}`,
    color: COLORS.textPrimary,
    fontFamily: '"JetBrains Mono", monospace',
  };

  // Detail view -- reuses SignalAnalysisPage wholesale (same waveform/spectrum/
  // marker readout as the live view), just fed a past session's reading instead
  // of the live `latest` one. No chart code duplicated.
  if (selected) {
    return (
      <div className="space-y-4">
        <button
          onClick={() => { setSelected(null); setDetail(null); setDetailError(null); }}
          style={{ color: COLORS.textSecondary, fontFamily: '"JetBrains Mono", monospace' }}
          className="text-xs"
        >
          ← กลับไปที่รายการ session
        </button>

        <Panel title="Session">
          <div className="flex items-center gap-2 flex-wrap">
            <span style={{ color: COLORS.textPrimary, fontFamily: '"JetBrains Mono", monospace' }} className="text-sm font-medium">
              {selected.device_id}
            </span>
            <span
              style={{ color: selected.label === 'monitoring' ? COLORS.cyan : selected.label === 'unlabeled' ? COLORS.red : COLORS.amber, fontFamily: '"JetBrains Mono", monospace' }}
              className="text-sm font-bold uppercase"
            >
              {selected.label}
            </span>
            <span style={{ color: COLORS.textSecondary, fontFamily: '"JetBrains Mono", monospace' }} className="text-sm">· trial {selected.trial}</span>
            {detail?.timestamp && (
              <span style={{ color: COLORS.textSecondary }} className="text-xs">
                · แสดง batch ที่มี RMS สูงสุด, บันทึกเมื่อ {new Date(detail.timestamp).toLocaleString()}
              </span>
            )}
          </div>
        </Panel>

        {detailLoading && <div style={{ color: COLORS.textSecondary }} className="text-sm">กำลังโหลด...</div>}
        {detailError && (
          <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: COLORS.red }} className="rounded-lg p-3 text-sm">
            โหลด session ไม่ได้: {detailError}
          </div>
        )}
        {detail && !detailError && <SignalAnalysisPage latest={detail} />}
      </div>
    );
  }

  // List view
  return (
    <div className="space-y-4">
      <Panel title="ตัวกรอง">
        <div className="flex gap-3 flex-wrap">
          <select value={deviceFilter} onChange={(e) => setDeviceFilter(e.target.value)} style={selectStyle} className="text-xs px-3 py-1.5 rounded uppercase font-medium">
            <option value="">อุปกรณ์ทั้งหมด</option>
            {devices.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <select value={labelFilter} onChange={(e) => setLabelFilter(e.target.value)} style={selectStyle} className="text-xs px-3 py-1.5 rounded uppercase font-medium">
            <option value="">label ทั้งหมด</option>
            {[...TRAINING_LABELS, 'monitoring', 'unlabeled'].map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </div>
      </Panel>

      <Panel title="Session แยกตามวัน">
        {loading && <div style={{ color: COLORS.textSecondary }} className="text-sm">กำลังโหลด...</div>}
        {error && (
          <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: COLORS.red }} className="rounded-lg p-3 text-sm">
            โหลดประวัติไม่ได้: {error}
          </div>
        )}
        {!loading && !error && days.length === 0 && (
          <div style={{ color: COLORS.textSecondary }} className="text-sm">ยังไม่มี session ที่บันทึกไว้</div>
        )}
        {days.map((day) => (
          <div key={day.date} className="mb-5 last:mb-0">
            <div style={{ color: COLORS.textPrimary, fontFamily: '"JetBrains Mono", monospace' }} className="text-sm font-bold uppercase mb-2">
              {formatThaiDate(day.date)}
            </div>
            <div className="flex flex-col gap-2">
              {day.sessions.map((s) => {
                const labelColor = s.label === 'monitoring' ? COLORS.cyan : s.label === 'unlabeled' ? COLORS.red : COLORS.amber;
                return (
                  <button
                    key={`${s.device_id}-${s.label}-${s.trial}`}
                    onClick={() => openSession(s)}
                    style={{ background: 'transparent', border: `1px solid ${COLORS.border}` }}
                    className="text-left rounded p-2.5 flex items-center justify-between gap-3 flex-wrap"
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <span style={{ color: COLORS.textPrimary, fontFamily: '"JetBrains Mono", monospace' }} className="text-sm font-medium">{s.device_id}</span>
                      <span style={{ color: labelColor, fontFamily: '"JetBrains Mono", monospace' }} className="text-xs font-bold uppercase">{s.label}</span>
                      <span style={{ color: COLORS.textSecondary }} className="text-xs">· trial {s.trial}</span>
                      <span style={{ color: COLORS.textSecondary }} className="text-xs">
                        · {new Date(s.start_time).toLocaleTimeString()}–{new Date(s.end_time).toLocaleTimeString()}
                      </span>
                    </div>
                    <div style={{ color: COLORS.textSecondary, fontFamily: '"JetBrains Mono", monospace' }} className="text-xs shrink-0">
                      RMS เฉลี่ย {s.avg_rms.x?.toFixed(3) ?? '--'} / {s.avg_rms.y?.toFixed(3) ?? '--'} / {s.avg_rms.z?.toFixed(3) ?? '--'} g
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </Panel>
    </div>
  );
}

const PAGES = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, Component: OverviewPage },
  { id: 'signal', label: 'Signal Analysis', icon: Activity, Component: SignalAnalysisPage },
  { id: 'prediction', label: 'AI Prediction', icon: Cpu, Component: PredictionPage },
  { id: 'trend', label: 'Trend Analysis', icon: TrendingUp, Component: TrendPage },
  { id: 'history', label: 'History', icon: History, Component: HistoryPage },
];

export default function MotorFaultDashboard() {
  const [page, setPage] = useState('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const devices = useDeviceList();
  const [selectedDevice, setSelectedDevice] = useState(null);
  useEffect(() => {
    if (!selectedDevice && devices.length > 0) setSelectedDevice(devices[0]);
  }, [devices, selectedDevice]);

  const { latest, history, severity, session, error, loading, startSession, sessionBusy, sessionError } = useApiData(selectedDevice);
  const active = PAGES.find((p) => p.id === page);
  const ActivePage = active.Component;

  const dataAgeMs = latest?.timestamp ? Date.now() - new Date(latest.timestamp).getTime() : null;
  const isStale = dataAgeMs !== null && dataAgeMs > 15000; // ESP32 sends roughly every 1s when actively running
  let statusLabel = 'ออนไลน์';
  let statusColor = COLORS.green;
  if (error) {
    statusLabel = 'ขาดการเชื่อมต่อ';
    statusColor = COLORS.red;
  } else if (isStale) {
    statusLabel = 'ข้อมูลเก่า';
    statusColor = COLORS.amber;
  }

  return (
    <div style={{ fontFamily: 'Inter, sans-serif', minHeight: '100vh' }} className="flex">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;700&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500;700&display=swap');
      `}</style>

      {/* Backdrop -- click to close the sidebar */}
      {sidebarOpen && (
        <div onClick={() => setSidebarOpen(false)} className="fixed inset-0 bg-black/50 z-40" />
      )}

      {/* Sidebar -- same overlay + slide-in behavior on every screen size */}
      <div
        style={{ width: 220, background: SIDEBAR.bg }}
        className={`flex flex-col p-4 shrink-0 fixed inset-y-0 left-0 z-50 transition-transform duration-200 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="flex items-center justify-between mb-8 px-2 pt-1">
          <div className="flex items-center gap-2">
            <Gauge size={20} color={COLORS.amber} />
            <span style={{ color: '#FFFFFF', fontFamily: '"Space Grotesk", sans-serif', letterSpacing: '0.02em' }} className="font-bold text-sm">MOTOR MONITOR</span>
          </div>
          <button onClick={() => setSidebarOpen(false)} style={{ color: SIDEBAR.text }}>
            <X size={18} />
          </button>
        </div>
        <nav className="flex flex-col gap-1">
          {PAGES.map((p) => {
            const Icon = p.icon;
            const isActive = page === p.id;
            return (
              <button
                key={p.id}
                onClick={() => { setPage(p.id); setSidebarOpen(false); }}
                style={{
                  background: isActive ? SIDEBAR.hoverBg : 'transparent',
                  color: isActive ? SIDEBAR.textActive : SIDEBAR.text,
                }}
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm text-left"
              >
                <Icon size={16} />
                {p.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Main content */}
      <div style={{ background: COLORS.bg, color: COLORS.textPrimary }} className="flex-1 p-6 overflow-auto w-full">
        <button
          onClick={() => setSidebarOpen(true)}
          className="mb-4 flex items-center gap-2"
          style={{ color: COLORS.textPrimary }}
        >
          <Menu size={22} />
          <span style={{ fontFamily: '"Space Grotesk", sans-serif' }} className="font-bold text-sm">MOTOR MONITOR</span>
        </button>

        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
          <div>
            <div style={{ fontFamily: '"Space Grotesk", sans-serif' }} className="text-xl font-bold">{active.label}</div>
            <div style={{ color: COLORS.textSecondary }} className="text-sm mt-1">ADXL345 · เรือนลูกปืนด้าน DE · 6201</div>
          </div>
          <div className="flex items-center gap-3">
            {devices.length > 0 ? (
              <select
                value={selectedDevice || ''}
                onChange={(e) => setSelectedDevice(e.target.value)}
                style={{
                  background: COLORS.panel,
                  border: `1px solid ${COLORS.border}`,
                  color: COLORS.textPrimary,
                  fontFamily: '"JetBrains Mono", monospace',
                }}
                className="text-sm px-3 py-1.5 rounded"
              >
                {devices.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            ) : (
              <span style={{ color: COLORS.textSecondary }} className="text-xs">ยังไม่มีอุปกรณ์ -- กำลังรอ ESP32 เครื่องแรก</span>
            )}
            <div className="flex items-center gap-2">
              <span style={{ background: statusColor }} className="w-2.5 h-2.5 rounded-full inline-block animate-pulse" />
              <span style={{ color: statusColor, fontFamily: '"JetBrains Mono", monospace' }} className="text-sm font-medium">{statusLabel}</span>
            </div>
          </div>
        </div>

        {error && (
          <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: COLORS.red }} className="rounded-lg p-3 mb-4 text-sm">
            เชื่อมต่อ backend ไม่ได้: {error} เช็คว่า API_BASE_URL ชี้ไปที่ Render service ที่ deploy ไว้ถูกต้อง, backend ตื่นแล้ว (request แรกหลัง idle อาจใช้เวลา 30-50 วินาที), และ ESP32 ส่งข้อมูลมาแล้วอย่างน้อย 1 batch
          </div>
        )}

        {!error && isStale && (
          <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', color: COLORS.amber }} className="rounded-lg p-3 mb-4 text-sm">
            เชื่อมต่อ backend ได้ แต่ข้อมูลล่าสุดมีอายุ {formatDuration(dataAgeMs)} แล้ว -- ESP32 ดูเหมือนไม่ได้ส่งข้อมูลอยู่ในตอนนี้ เช็คว่าเปิดเครื่องอยู่ เชื่อมต่อ WiFi แล้ว และ sketch กำลังรันอยู่
          </div>
        )}

        {loading && !latest && !error && (
          <div style={{ color: COLORS.textSecondary }} className="text-sm mb-4">กำลังโหลด...</div>
        )}

        <ActivePage latest={latest} history={history} severity={severity} session={session} startSession={startSession} sessionBusy={sessionBusy} sessionError={sessionError} deviceId={selectedDevice} />
      </div>
    </div>
  );
}