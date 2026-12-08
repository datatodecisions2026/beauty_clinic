import { useEffect } from "react"
import { useParams } from "react-router-dom"
import api from "../lib/api"

// A printed promo QR lands here: count the scan, then forward to the page the promo points at
export default function ScanRedirect() {
  const { code } = useParams()
  useEffect(() => {
    api.get(`/promos/scan/${encodeURIComponent(code)}`)
      .then(({ data }) => window.location.replace(data.target))
      .catch(() => window.location.replace("/"))
  }, [code])
  return <div className="loading-wrap"><div className="spinner" /></div>
}
