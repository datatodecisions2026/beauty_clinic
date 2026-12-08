import os
os.environ.setdefault("DATABASE_URL", "postgresql+asyncpg://x:x@localhost/x")
os.environ.setdefault("SECRET_KEY", "x")

from datetime import date
from types import SimpleNamespace as P
from app.routers.marketing import redeem_problem, new_code, CODE_RE
from app.schemas import PromoIn
import pytest


def promo(**kw):
    base = dict(active=True, starts_on=None, ends_on=None, max_uses=None, uses=0)
    return P(**{**base, **kw})


def test_redeem_rules():
    today = date(2026, 12, 8)
    assert redeem_problem(promo(), today) is None
    assert "switched off" in redeem_problem(promo(active=False), today)
    assert "starts" in redeem_problem(promo(starts_on=date(2026, 12, 9)), today)
    assert "expired" in redeem_problem(promo(ends_on=date(2026, 12, 7)), today)
    assert redeem_problem(promo(ends_on=today), today) is None  # last day still valid
    assert "fully used" in redeem_problem(promo(max_uses=1, uses=1), today)


def test_codes_and_targets():
    assert CODE_RE.match(new_code("gift")) and new_code("gift").startswith("GIFT-")
    PromoIn(title="x", target="/bookings"); PromoIn(title="x", target="https://instagram.com/x")
    for bad in ["javascript:alert(1)", "http://x.com", "//evil.com x"]:
        with pytest.raises(Exception):
            PromoIn(title="x", target=bad)
