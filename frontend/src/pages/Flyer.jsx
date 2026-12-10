import { Link } from "react-router-dom"
import { useQuery } from "@tanstack/react-query"
import api from "../lib/api"
import { HOURS, CONTACT } from "../lib/clinic"

// Online business flyer: what the printed "links" QR code opens. Phone-first, one screen of taps.
const SOCIALS = [
  { href: CONTACT.instagram, icon: "fab fa-instagram", label: "Instagram" },
  { href: CONTACT.facebook, icon: "fab fa-facebook-f", label: "Facebook" },
  { href: CONTACT.tiktok, icon: "fab fa-tiktok", label: "TikTok" },
]

export default function Flyer() {
  const { data: services = [] } = useQuery({
    queryKey: ["services"],
    queryFn: async () => (await api.get("/services")).data,
  })
  const today = new Date().toLocaleDateString("en-US", { weekday: "long" })

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg)", padding: "32px 16px 48px" }}>
      <div style={{ maxWidth: 440, margin: "0 auto", textAlign: "center" }}>
        <img src="/images/logo.png" alt="" style={{ display: "block", margin: "0 auto", width: 84, height: 84, borderRadius: "50%", border: "2px solid var(--pink)", objectFit: "cover", background: "#fff" }} />
        <h1 style={{ fontFamily: "'Bodoni Moda', serif", fontStyle: "italic", fontSize: "2.1rem", margin: "14px 0 2px" }}>Mary Nassif Chbat</h1>
        <div style={{ letterSpacing: 5, fontSize: "0.72rem", fontWeight: 700, color: "#A88458" }}>BEAUTY CLINIC</div>
        <p style={{ color: "var(--muted)", fontSize: "0.9rem", margin: "12px 0 24px" }}>
          Facials, makeup, nails, lashes and more, by an expert team in Sed El Boushrieh.
        </p>

        <div style={{ display: "grid", gap: 10 }}>
          <Link to="/bookings" style={{ ...btn, background: "var(--pink)", color: "#fff", borderColor: "var(--pink)" }}>
            <i className="fas fa-calendar-check" /> Book an appointment
          </Link>
          <a href={CONTACT.whatsapp} target="_blank" rel="noreferrer" style={{ ...btn, background: "#7B2337", color: "#fff", borderColor: "#7B2337" }}>
            <i className="fab fa-whatsapp" /> WhatsApp us
          </a>
          {SOCIALS.map(s => (
            <a key={s.label} href={s.href} target="_blank" rel="noreferrer" style={btn}>
              <i className={s.icon} /> {s.label} <span style={{ color: "var(--muted)", fontWeight: 500 }}>{CONTACT.handle}</span>
            </a>
          ))}
          <a href={CONTACT.tel} style={btn}><i className="fas fa-phone" /> Call {CONTACT.phone}</a>
          <a href={CONTACT.maps} target="_blank" rel="noreferrer" style={btn}><i className="fas fa-map-marker-alt" /> Directions</a>
        </div>

        {services.length > 0 && <>
          <h2 style={h2}>Our services</h2>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
            {services.map(s => (
              <span key={s.id} style={{ background: "#fff", border: "1px solid var(--border)", borderRadius: 999, padding: "6px 14px", fontSize: "0.82rem" }}>{s.servicetype}</span>
            ))}
          </div>
        </>}

        <h2 style={h2}>Opening hours</h2>
        <div style={{ background: "#fff", border: "1px solid var(--border)", borderRadius: "var(--radius)", padding: "6px 18px", textAlign: "left" }}>
          {HOURS.map(([d, h]) => (
            <div key={d} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", fontSize: "0.88rem", borderBottom: "1px solid #f0ede6",
              fontWeight: d === today ? 700 : 400, color: h === "Closed" ? "var(--muted)" : "var(--text)" }}>
              <span>{d}{d === today && " (today)"}</span><span>{h}</span>
            </div>
          ))}
        </div>

        <p style={{ color: "var(--muted)", fontSize: "0.82rem", marginTop: 24, lineHeight: 1.7 }}>
          {CONTACT.address}<br />
          <a href={`mailto:${CONTACT.email}`} style={{ color: "var(--muted)" }}>{CONTACT.email}</a><br />
          <Link to="/" style={{ color: "#A88458", fontWeight: 600 }}>Visit our website</Link>
        </p>
      </div>
    </div>
  )
}

const btn = {
  display: "flex", alignItems: "center", justifyContent: "center", gap: 10, padding: "14px 18px",
  borderRadius: 999, border: "1.5px solid var(--border)", background: "#fff", color: "var(--dark)",
  fontWeight: 700, fontSize: "0.95rem", textDecoration: "none",
}
const h2 = { fontSize: "1.5rem", margin: "32px 0 12px" }
