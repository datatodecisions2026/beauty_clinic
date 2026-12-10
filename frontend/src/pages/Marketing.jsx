import { useState, useEffect } from "react"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import QRCode from "qrcode"
import api from "../lib/api"
import { useAdminGuard } from "../hooks/useAuth"

// Printed QR codes must keep working whatever address the owner opened this page from
const SITE = "https://www.marynassifchbat.com"
const promoLink = (code) => `${SITE}/p/${code}`

const KINDS = {
  promo:    { label: "Promo / offer", badge: "Special offer",  icon: "fa-bullhorn" },
  gift:     { label: "Gift voucher",  badge: "Gift voucher",   icon: "fa-gift" },
  referral: { label: "Referral code", badge: "Refer a friend", icon: "fa-user-friends" },
}
const TARGETS = [
  ["/", "Home page"], ["/bookings", "Booking page"], ["/signup", "Sign up page"],
  ["/reviews", "Reviews page"], ["/about", "About page"],
]
const STATIC_QR = [
  { title: "Online flyer (links & socials)", sub: "marynassifchbat.com/flyer", file: "qr-branded-flyer", formats: ["png"] },
  { title: "Online flyer, plain", sub: "marynassifchbat.com/flyer", file: "qr-plain-flyer", formats: ["png", "svg"] },
  { title: "Website", sub: "marynassifchbat.com", file: "qr-plain-website", formats: ["png", "svg"] },
  { title: "Booking page", sub: "marynassifchbat.com/bookings", file: "qr-plain-booking", formats: ["png", "svg"] },
  { title: "Branded card", sub: "Opens the website", file: "qr-branded", formats: ["png"] },
]

const fmtDate = (d) => d ? new Date(d + "T00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : ""
const offerText = (p) => !p.discount_value ? "" :
  p.discount_type === "percent" ? `${+p.discount_value}% off` : `$${+p.discount_value}`
const validityText = (p) => p.ends_on ? `Valid until ${fmtDate(p.ends_on)}` : ""

function shareMessage(p) {
  const offer = offerText(p), until = p.ends_on ? ` (until ${fmtDate(p.ends_on)})` : "", link = promoLink(p.code)
  if (p.kind === "gift")
    return `🎁 A gift for you${p.note ? `, ${p.note}` : ""}! ${offer ? offer + " at" : "A treat at"} Mary Nassif Chbat Beauty Clinic. Gift code: ${p.code}${until}. Book here: ${link}`
  if (p.kind === "referral")
    return `💛 I love Mary Nassif Chbat Beauty Clinic! Mention my code ${p.code} when you book${offer ? ` and get ${offer}` : ""}: ${link}`
  return `✨ ${p.title} at Mary Nassif Chbat Beauty Clinic! ${offer ? `${offer} with code ${p.code}` : `Use code ${p.code}`}${until}. Book here: ${link}`
}

// ── Printable card (flyer, gift card, Instagram story) drawn on a canvas ──────
async function drawCard(p, w, h) {
  await document.fonts.ready
  const c = document.createElement("canvas"); c.width = w; c.height = h
  const g = c.getContext("2d"), u = w / 100 // 1u = 1% of width
  const SERIF = "'Bodoni Moda', Georgia, serif", SANS = "'Plus Jakarta Sans', Arial, sans-serif"
  g.fillStyle = "#F9F6F0"; g.fillRect(0, 0, w, h)
  g.strokeStyle = "#C5A880"; g.lineWidth = u * 0.6; g.strokeRect(u * 3, u * 3, w - u * 6, h - u * 6)
  g.textAlign = "center"
  const text = (t, y, font, color) => { g.font = font; g.fillStyle = color; g.fillText(t, w / 2, y, w - u * 14) }

  const tall = h / w > 1.6 // Instagram story: push content down and use a bigger QR
  let y = h * (tall ? 0.18 : 0.1)
  text("Mary Nassif Chbat", y, `italic 700 ${u * 7}px ${SERIF}`, "#1A1519")
  text("B E A U T Y   C L I N I C", y += u * 5, `600 ${u * 2.6}px ${SANS}`, "#A88458")
  text(KINDS[p.kind].badge.toUpperCase(), y += h * 0.07, `700 ${u * 3}px ${SANS}`, "#7B2337")
  text(p.title, y += u * 9, `700 ${u * 7.5}px ${SERIF}`, "#1A1519")
  const offer = offerText(p)
  if (offer) text(offer.toUpperCase(), y += u * 13, `900 ${u * 12}px ${SERIF}`, "#7B2337")
  if (p.note && p.kind === "gift") text(`For ${p.note}`, y += u * 7, `italic 400 ${u * 4}px ${SERIF}`, "#1A1519")

  const size = Math.min(w * (tall ? 0.62 : 0.5), h - y - u * 30)
  const qr = document.createElement("canvas")
  await QRCode.toCanvas(qr, promoLink(p.code), { width: size, margin: 1, errorCorrectionLevel: "M", color: { dark: "#1A1519", light: "#F9F6F0" } })
  const qy = y + u * 6
  g.drawImage(qr, (w - size) / 2, qy, size, size)

  y = qy + size + u * 7
  text(`Code: ${p.code}`, y, `700 ${u * 4}px ${SANS}`, "#1A1519")
  const valid = validityText(p)
  if (valid) text(valid, y + u * 5, `400 ${u * 3}px ${SANS}`, "#878A8E")
  text("Scan to book your glow", h - u * 9, `italic 600 ${u * 4}px ${SERIF}`, "#A88458")
  return c
}

const download = (url, name) => Object.assign(document.createElement("a"), { href: url, download: name }).click()

// Opens the image alone in a new tab and starts the browser's print dialog
function printImage(src, widthCm = 10) {
  const w = window.open("", "_blank")
  if (!w) return window.open(src, "_blank") // popup blocked: just show the image
  w.document.write(`<title>Print</title><img src="${src}" style="width:${widthCm}cm;display:block;margin:1.5cm auto" onload="print()">`)
  w.document.close()
}

// ─────────────────────────────────────────────────────────────────────────────
export default function Marketing() {
  const user = useAdminGuard()
  const { data: promos = [], isLoading } = useQuery({
    queryKey: ["promos"],
    queryFn: async () => (await api.get("/promos")).data,
    enabled: !!user && user !== "forbidden",
  })

  if (!user) return <div className="loading-wrap"><div className="spinner" /></div>
  if (user === "forbidden") return (
    <div className="admin-page"><div className="container" style={{ textAlign: "center", paddingTop: 80 }}>
      <h2>Access Denied</h2><p style={{ color: "var(--muted)" }}>You need staff privileges to view this page.</p>
    </div></div>
  )

  const live = promos.filter(p => p.active)
  return (
    <div className="admin-page">
      <div className="container">
        <div style={{ marginBottom: 28 }}>
          <span className="section-tag">Grow the business</span>
          <h1 className="section-title" style={{ marginBottom: 4 }}>Marketing</h1>
          <p style={{ color: "var(--muted)", fontSize: "0.88rem" }}>
            Make offers, gift vouchers and referral codes, each with its own QR code to print or share.
          </p>
        </div>

        <div className="admin-stats" style={{ marginBottom: 28 }}>
          <Stat icon="fa-tags" label="Active codes" value={live.length} />
          <Stat icon="fa-qrcode" label="QR scans" value={promos.reduce((s, p) => s + p.scans, 0)} color="#60a5fa" />
          <Stat icon="fa-check-circle" label="Codes used" value={promos.reduce((s, p) => s + p.uses, 0)} color="#4ade80" />
          <Stat icon="fa-gift" label="Gift vouchers" value={promos.filter(p => p.kind === "gift").length} color="#7B2337" />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(320px, 100%), 1fr))", gap: 20, marginBottom: 36 }}>
          <CreateForm />
          <RedeemBox />
        </div>

        <h2 style={{ fontSize: "1.6rem", marginBottom: 16 }}>Your codes</h2>
        {isLoading ? <div className="spinner" /> : promos.length === 0 ? (
          <p style={{ color: "var(--muted)", marginBottom: 36 }}>No codes yet. Create your first offer above.</p>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(300px, 100%), 1fr))", gap: 20, marginBottom: 40 }}>
            {promos.map(p => <PromoCard key={p.id} p={p} />)}
          </div>
        )}

        <h2 style={{ fontSize: "1.6rem", marginBottom: 6 }}>Clinic QR codes</h2>
        <p style={{ color: "var(--muted)", fontSize: "0.85rem", marginBottom: 16 }}>
          Everyday codes for brochures and stickers. Print at least 2.5 cm wide and scan a test copy with a phone first.
          Send the SVG to a print shop: it stays sharp at any size.
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(220px, 100%), 1fr))", gap: 20 }}>
          {STATIC_QR.map(q => (
            <div key={q.file} style={panel}>
              <img src={`/qr/${q.file}.png`} alt={`${q.title} QR code`} style={{ width: "100%", height: 200, objectFit: "contain", background: "#fff", borderRadius: 8 }} />
              <div style={{ fontWeight: 700, marginTop: 12 }}>{q.title}</div>
              <div style={{ fontSize: "0.78rem", color: "var(--muted)", marginBottom: 12 }}>{q.sub}</div>
              <div style={actions}>
                {q.formats.map(f => (
                  <a key={f} href={`/qr/${q.file}.${f}`} download className="btn btn-sm btn-ghost">
                    <i className="fas fa-download" /> {f.toUpperCase()}
                  </a>
                ))}
                <button type="button" className="btn btn-sm btn-pink" onClick={() => printImage(`/qr/${q.file}.png`, q.file.startsWith("qr-branded") ? 9 : 5)}>
                  <i className="fas fa-print" /> Print
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

const panel = { background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "var(--radius)", padding: 20, boxShadow: "var(--shadow-sm)" }
const actions = { display: "flex", flexWrap: "wrap", gap: 8 }

function Stat({ icon, label, value, color = "var(--pink)" }) {
  return (
    <div className="admin-stat">
      <div className="admin-stat-icon" style={{ background: `${color}18`, color }}><i className={"fas " + icon} /></div>
      <div><div className="admin-stat-num">{value}</div><div className="admin-stat-label">{label}</div></div>
    </div>
  )
}

const EMPTY = { kind: "promo", title: "", discount_type: "percent", discount_value: "", starts_on: "", ends_on: "", max_uses: "", target: "/bookings", note: "", code: "" }

function CreateForm() {
  const qc = useQueryClient()
  const [f, setF] = useState(EMPTY)
  const [err, setErr] = useState("")
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  const create = useMutation({
    mutationFn: async () => {
      const body = { ...f }
      for (const k of ["discount_value", "starts_on", "ends_on", "max_uses", "note", "code"]) if (body[k] === "") body[k] = null
      if (!body.discount_value) body.discount_type = null
      return (await api.post("/promos", body)).data
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["promos"] }); setF({ ...EMPTY, kind: f.kind }); setErr("") },
    onError: (e) => setErr(errText(e)),
  })

  const pickKind = (kind) => setF({ ...f, kind, max_uses: kind === "gift" ? "1" : f.max_uses })
  const noteLabel = { promo: "Message (optional)", gift: "Gift for (name)", referral: "Client who refers" }[f.kind]

  return (
    <form style={panel} onSubmit={(e) => { e.preventDefault(); create.mutate() }}>
      <h3 style={{ fontSize: "1.3rem", marginBottom: 14 }}>Create a code</h3>
      <div style={{ ...actions, marginBottom: 16 }}>
        {Object.entries(KINDS).map(([k, v]) => (
          <button key={k} type="button" onClick={() => pickKind(k)} className={`btn btn-sm ${f.kind === k ? "btn-pink" : "btn-ghost"}`}>
            <i className={"fas " + v.icon} /> {v.label}
          </button>
        ))}
      </div>
      <div style={grid2}>
        <Field label="Title" full><input className="form-input" required maxLength={80} value={f.title} onChange={set("title")}
          placeholder={{ promo: "Summer glow facial", gift: "Mother's Day gift", referral: "Friends of Rita" }[f.kind]} /></Field>
        <Field label="Discount">
          <div style={{ display: "flex", gap: 6 }}>
            <select className="form-select" style={{ width: 70, flexShrink: 0 }} value={f.discount_type} onChange={set("discount_type")}>
              <option value="percent">%</option><option value="amount">$</option>
            </select>
            <input className="form-input" type="number" min="0" step="any" value={f.discount_value} onChange={set("discount_value")} style={{ minWidth: 0 }} placeholder={f.discount_type === "percent" ? "20" : "50"} />
          </div>
        </Field>
        <Field label="Max uses"><input className="form-input" type="number" min="1" value={f.max_uses} onChange={set("max_uses")} placeholder="No limit" /></Field>
        <Field label="Starts"><input className="form-input" type="date" value={f.starts_on} onChange={set("starts_on")} /></Field>
        <Field label="Ends"><input className="form-input" type="date" value={f.ends_on} onChange={set("ends_on")} /></Field>
        <Field label="QR opens">
          <select className="form-select" value={f.target} onChange={set("target")}>
            {TARGETS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Field label="Own code (optional)"><input className="form-input" value={f.code} onChange={set("code")} placeholder="Auto, e.g. SUMMER20" style={{ textTransform: "uppercase" }} /></Field>
        <Field label={noteLabel} full><input className="form-input" maxLength={300} value={f.note} onChange={set("note")} /></Field>
      </div>
      {err && <p style={{ color: "#991b1b", fontSize: "0.85rem", marginTop: 10 }}>{err}</p>}
      <button className="btn btn-pink" style={{ marginTop: 16 }} disabled={create.isPending}>
        <i className="fas fa-plus" /> {create.isPending ? "Creating…" : "Create"}
      </button>
    </form>
  )
}

const grid2 = { display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 }
function Field({ label, full, children }) {
  return <label style={{ gridColumn: full ? "1 / -1" : undefined }}><span className="form-label">{label}</span>{children}</label>
}
const errText = (e) => e.response?.data?.detail?.[0]?.msg || e.response?.data?.detail || "Something went wrong"

function RedeemBox() {
  const qc = useQueryClient()
  const [code, setCode] = useState("")
  const [msg, setMsg] = useState(null)
  const redeem = useMutation({
    mutationFn: async () => (await api.post("/promos/redeem", { code })).data,
    onSuccess: (p) => {
      qc.invalidateQueries({ queryKey: ["promos"] }); setCode("")
      setMsg({ ok: true, text: `${p.code} accepted: ${p.title}${offerText(p) ? `, ${offerText(p)}` : ""}. Used ${p.uses}${p.max_uses ? ` of ${p.max_uses}` : ""} times.` })
    },
    onError: (e) => setMsg({ ok: false, text: errText(e) }),
  })
  return (
    <form style={{ ...panel, alignSelf: "start" }} onSubmit={(e) => { e.preventDefault(); redeem.mutate() }}>
      <h3 style={{ fontSize: "1.3rem", marginBottom: 6 }}>A client has a code?</h3>
      <p style={{ color: "var(--muted)", fontSize: "0.85rem", marginBottom: 14 }}>
        Type the code from their voucher or phone. It checks the dates and uses, then counts one use.
      </p>
      <div style={{ display: "flex", gap: 8 }}>
        <input className="form-input" required value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="GIFT-AB12CD" style={{ minWidth: 0 }} />
        <button className="btn btn-pink" disabled={redeem.isPending}>Use code</button>
      </div>
      {msg && <p style={{ marginTop: 12, fontSize: "0.88rem", fontWeight: 600, color: msg.ok ? "#065f46" : "#991b1b" }}>
        <i className={`fas fa-${msg.ok ? "check-circle" : "times-circle"}`} /> {msg.text}
      </p>}
    </form>
  )
}

function PromoCard({ p }) {
  const qc = useQueryClient()
  const [qr, setQr] = useState(null)
  const [copied, setCopied] = useState(false)
  useEffect(() => { QRCode.toDataURL(promoLink(p.code), { width: 220, margin: 1 }).then(setQr) }, [p.code])

  const refresh = () => qc.invalidateQueries({ queryKey: ["promos"] })
  const toggle = useMutation({ mutationFn: () => api.patch(`/promos/${p.id}`, { active: !p.active }), onSuccess: refresh })
  const remove = useMutation({ mutationFn: () => api.delete(`/promos/${p.id}`), onSuccess: refresh })

  const flyer = async () => (await drawCard(p, 1240, 1754)).toDataURL("image/png")
  const msg = shareMessage(p)
  const expired = p.ends_on && new Date(p.ends_on + "T23:59") < new Date()
  const full = p.max_uses && p.uses >= p.max_uses
  const status = !p.active ? ["Paused", "#878A8E"] : expired ? ["Expired", "#991b1b"] : full ? ["Fully used", "#991b1b"] : ["Live", "#065f46"]

  return (
    <div style={{ ...panel, opacity: p.active ? 1 : 0.7 }}>
      <div style={{ display: "flex", gap: 14 }}>
        {qr && <img src={qr} alt={`QR for ${p.code}`} style={{ width: 96, height: 96, flexShrink: 0 }} />}
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: "0.7rem", fontWeight: 700, letterSpacing: 1, color: "var(--pink)", textTransform: "uppercase" }}>
            <i className={"fas " + KINDS[p.kind].icon} /> {KINDS[p.kind].badge}
            <span style={{ color: status[1], marginLeft: 8 }}>● {status[0]}</span>
          </div>
          <div style={{ fontWeight: 700, fontSize: "1.05rem", margin: "4px 0" }}>{p.title}</div>
          <div style={{ fontFamily: "monospace", fontSize: "0.9rem" }}>{p.code}</div>
          <div style={{ fontSize: "0.78rem", color: "var(--muted)", marginTop: 4 }}>
            {[offerText(p), p.note && (p.kind === "referral" ? `by ${p.note}` : p.kind === "gift" ? `for ${p.note}` : ""), validityText(p)].filter(Boolean).join(" · ")}
          </div>
        </div>
      </div>

      <div style={{ display: "flex", gap: 18, margin: "14px 0", fontSize: "0.85rem" }}>
        <span><b>{p.scans}</b> scans</span>
        <span><b>{p.uses}</b>{p.max_uses ? ` / ${p.max_uses}` : ""} used</span>
      </div>

      <div style={actions}>
        <button type="button" className="btn btn-sm btn-pink" onClick={async () => printImage(await flyer(), p.kind === "gift" ? 10 : 14)}>
          <i className="fas fa-print" /> Print
        </button>
        <button type="button" className="btn btn-sm btn-ghost" onClick={async () => download(await flyer(), `${p.code}-flyer.png`)}>
          <i className="fas fa-download" /> Flyer
        </button>
        <button type="button" className="btn btn-sm btn-ghost" onClick={async () => download((await drawCard(p, 1080, 1920)).toDataURL("image/png"), `${p.code}-story.png`)}>
          <i className="fab fa-instagram" /> Story
        </button>
        <a className="btn btn-sm btn-ghost" href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer">
          <i className="fab fa-whatsapp" /> WhatsApp
        </a>
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => navigator.clipboard.writeText(msg).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500) })}>
          <i className="fas fa-copy" /> {copied ? "Copied" : "Copy text"}
        </button>
      </div>
      <div style={{ ...actions, marginTop: 10, borderTop: "1px solid var(--border)", paddingTop: 10 }}>
        <button type="button" className="btn-success-sm" onClick={() => toggle.mutate()}>{p.active ? "Pause" : "Resume"}</button>
        <button type="button" className="btn-danger-sm" onClick={() => window.confirm(`Delete ${p.code}? Printed copies will stop counting.`) && remove.mutate()}>Delete</button>
      </div>
    </div>
  )
}
