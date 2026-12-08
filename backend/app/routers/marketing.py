import re
import secrets
from datetime import date
from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, update, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from app.auth import get_current_staff
from app.database import get_db
from app.models import Promo
from app.schemas import PromoIn, PromoOut, PromoPatch

router = APIRouter(prefix="/promos", tags=["marketing"])

ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no 0/O/1/I: codes get read aloud and typed
PREFIX = {"promo": "PROMO", "gift": "GIFT", "referral": "REF"}
CODE_RE = re.compile(r"^[A-Z0-9-]{3,24}$")


def new_code(kind: str) -> str:
    return f"{PREFIX[kind]}-" + "".join(secrets.choice(ALPHABET) for _ in range(6))


def redeem_problem(p: Promo, today: date) -> str | None:
    """Why this code can't be used today, or None if it can."""
    if not p.active:
        return "This code is switched off"
    if p.starts_on and today < p.starts_on:
        return f"This code starts on {p.starts_on:%d %b %Y}"
    if p.ends_on and today > p.ends_on:
        return f"This code expired on {p.ends_on:%d %b %Y}"
    if p.max_uses is not None and p.uses >= p.max_uses:
        return "This code has been fully used"
    return None


@router.get("", response_model=List[PromoOut])
async def list_promos(db: AsyncSession = Depends(get_db), _=Depends(get_current_staff)):
    result = await db.execute(select(Promo).order_by(Promo.created_at.desc()))
    return result.scalars().all()


@router.post("", response_model=PromoOut, status_code=201)
async def create_promo(data: PromoIn, db: AsyncSession = Depends(get_db), _=Depends(get_current_staff)):
    if data.ends_on and data.starts_on and data.ends_on < data.starts_on:
        raise HTTPException(422, "End date is before the start date")
    if data.discount_type == "percent" and (data.discount_value or 0) > 100:
        raise HTTPException(422, "A percentage can't be over 100")
    code = (data.code or "").strip().upper()
    if code and not CODE_RE.match(code):
        raise HTTPException(422, "Code: 3-24 letters, numbers or dashes")
    promo = Promo(**data.model_dump(exclude={"code"}), code=code or new_code(data.kind))
    db.add(promo)
    try:
        await db.commit()
    except IntegrityError:
        raise HTTPException(409, f"The code {promo.code} already exists")
    await db.refresh(promo)
    return promo


@router.patch("/{promo_id}", response_model=PromoOut)
async def patch_promo(promo_id: int, data: PromoPatch, db: AsyncSession = Depends(get_db), _=Depends(get_current_staff)):
    promo = await db.get(Promo, promo_id)
    if not promo:
        raise HTTPException(404, "Not found")
    if data.active is not None:
        promo.active = data.active
    await db.commit()
    await db.refresh(promo)
    return promo


@router.delete("/{promo_id}", status_code=204)
async def delete_promo(promo_id: int, db: AsyncSession = Depends(get_db), _=Depends(get_current_staff)):
    promo = await db.get(Promo, promo_id)
    if promo:
        await db.delete(promo)
        await db.commit()


@router.post("/redeem", response_model=PromoOut)
async def redeem(data: dict, db: AsyncSession = Depends(get_db), _=Depends(get_current_staff)):
    """Front desk: a client shows a code, mark one use of it."""
    code = str(data.get("code", "")).strip().upper()
    promo = (await db.execute(select(Promo).where(Promo.code == code))).scalar_one_or_none()
    if not promo:
        raise HTTPException(404, f"No code {code or '(empty)'} found")
    problem = redeem_problem(promo, date.today())
    if problem:
        raise HTTPException(409, problem)
    # Conditional update so two desks can't both use the last remaining redemption
    done = await db.execute(
        update(Promo)
        .where(Promo.id == promo.id, or_(Promo.max_uses.is_(None), Promo.uses < Promo.max_uses))
        .values(uses=Promo.uses + 1)
    )
    if done.rowcount == 0:
        raise HTTPException(409, "This code has been fully used")
    await db.commit()
    await db.refresh(promo)
    return promo


@router.get("/scan/{code}")
async def scan(code: str, db: AsyncSession = Depends(get_db)):
    """Public: a QR was scanned. Count it and say where to send the visitor."""
    result = await db.execute(
        update(Promo).where(Promo.code == code.upper()).values(scans=Promo.scans + 1).returning(Promo.target)
    )
    target = result.scalar_one_or_none()
    await db.commit()
    return {"target": target or "/"}
