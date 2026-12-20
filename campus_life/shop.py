"""Naija Life shop and inventory. Everything is fictional game cash, validated on the server.

The catalogue lives here in code (the browser only ever sends an item key and a quantity). Every function
is called inside the player's locked transaction (see play.play_act), so a purchase cannot race another
request for the same wallet, and a repeated nonce returns the stored result instead of buying twice.
"""
from .models import InventoryItem

MAX_BUY_AT_ONCE = 10
MAX_OWNED = 99

STORES = {
    'supermarket': {'name': 'Supermarket', 'icon': '🛒'},
    'clothes': {'name': 'Clothing shop', 'icon': '👕'},
    'electronics': {'name': 'Electronics shop', 'icon': '📱'},
    'furniture': {'name': 'Furniture shop', 'icon': '🛋️'},
}

# food has an effect (hunger / energy / wellbeing, applied on eating); everything else is owned and kept.
CATALOG = [
    {'key': 'bread', 'name': 'Agege bread', 'icon': '🍞', 'store': 'supermarket', 'price': 700, 'hunger': 18, 'energy': 3, 'wellbeing': 1},
    {'key': 'jollof', 'name': 'Jollof rice pack', 'icon': '🍛', 'store': 'supermarket', 'price': 1800, 'hunger': 35, 'energy': 8, 'wellbeing': 3},
    {'key': 'plantain', 'name': 'Fried plantain', 'icon': '🍌', 'store': 'supermarket', 'price': 900, 'hunger': 20, 'energy': 4, 'wellbeing': 2},
    {'key': 'zobo', 'name': 'Zobo drink', 'icon': '🥤', 'store': 'supermarket', 'price': 500, 'hunger': 6, 'energy': 6, 'wellbeing': 3},
    {'key': 'water', 'name': 'Sachet water', 'icon': '💧', 'store': 'supermarket', 'price': 100, 'hunger': 2, 'energy': 2, 'wellbeing': 1},
    {'key': 'tshirt', 'name': 'Plain T-shirt', 'icon': '👕', 'store': 'clothes', 'price': 3500, 'slot': 'top'},
    {'key': 'ankara', 'name': 'Ankara shirt', 'icon': '👔', 'store': 'clothes', 'price': 9000, 'slot': 'top'},
    {'key': 'jeans', 'name': 'Blue jeans', 'icon': '👖', 'store': 'clothes', 'price': 8000, 'slot': 'bottom'},
    {'key': 'sneakers', 'name': 'Sneakers', 'icon': '👟', 'store': 'clothes', 'price': 12000, 'slot': 'shoes'},
    {'key': 'cap', 'name': 'Face cap', 'icon': '🧢', 'store': 'clothes', 'price': 2500, 'slot': 'head'},
    {'key': 'earbuds', 'name': 'Earbuds', 'icon': '🎧', 'store': 'electronics', 'price': 6000},
    {'key': 'powerbank', 'name': 'Power bank', 'icon': '🔋', 'store': 'electronics', 'price': 9000},
    {'key': 'phone', 'name': 'Smartphone', 'icon': '📱', 'store': 'electronics', 'price': 60000},
    {'key': 'lamp', 'name': 'Reading lamp', 'icon': '💡', 'store': 'furniture', 'price': 5000},
    {'key': 'chair', 'name': 'Study chair', 'icon': '🪑', 'store': 'furniture', 'price': 15000},
]
BY_KEY = {i['key']: i for i in CATALOG}


def is_food(item):
    return 'hunger' in item


def _effect_text(item):
    if not is_food(item):
        return 'Kept in your bag'
    return f"Hunger +{item['hunger']} · Energy +{item['energy']} · Wellbeing +{item['wellbeing']}"


def catalog_view():
    return [{'key': i['key'], 'name': i['name'], 'icon': i['icon'], 'store': i['store'], 'price': i['price'],
             'effect': _effect_text(i), 'usable': is_food(i)} for i in CATALOG]


def inventory_view(user):
    rows = InventoryItem.objects.filter(user=user, qty__gt=0).order_by('item_key')
    out = []
    for r in rows:
        it = BY_KEY.get(r.item_key)
        if not it:
            continue
        out.append({'key': it['key'], 'name': it['name'], 'icon': it['icon'], 'store': it['store'], 'qty': r.qty, 'usable': is_food(it)})
    return out


def buy(profile, user, key, qty, store=None):
    """Spend game cash on `qty` of item `key`. Returns (ok, message, wallet_delta)."""
    it = BY_KEY.get(key)
    if not it:
        return False, 'That item is not sold here.', 0
    if store and it['store'] != store:
        return False, 'That item is not sold in this shop.', 0
    if isinstance(qty, bool) or not isinstance(qty, int) or not 1 <= qty <= MAX_BUY_AT_ONCE:
        return False, f'You can buy 1 to {MAX_BUY_AT_ONCE} at a time.', 0
    row = InventoryItem.objects.filter(user=user, item_key=key).first()
    have = row.qty if row else 0
    if have + qty > MAX_OWNED:
        return False, f'Your bag cannot hold more than {MAX_OWNED} of one thing.', 0
    cost = it['price'] * qty
    if profile.game_wallet < cost:
        return False, f"Not enough game cash. {it['name']} x{qty} costs ₦{cost:,}.", 0
    profile.game_wallet -= cost
    profile.save(update_fields=['game_wallet'])
    if row:
        row.qty = have + qty
        row.save(update_fields=['qty'])
    else:
        InventoryItem.objects.create(user=user, item_key=key, qty=qty)
    return True, f"Bought {it['name']} x{qty} for ₦{cost:,}. It is in your bag.", -cost


def use(profile, user, key):
    """Eat one food item from the bag. Only food can be used; other things are kept."""
    it = BY_KEY.get(key)
    if not it or not is_food(it):
        return False, 'You cannot use that.', 0
    row = InventoryItem.objects.filter(user=user, item_key=key, qty__gt=0).first()
    if not row:
        return False, f"You do not have any {it['name']}.", 0
    row.qty -= 1
    if row.qty:
        row.save(update_fields=['qty'])
    else:
        row.delete()
    clamp = lambda v: max(0, min(100, v))
    profile.hunger = clamp(profile.hunger + it['hunger'])
    profile.energy = clamp(profile.energy + it['energy'])
    profile.wellbeing = clamp(profile.wellbeing + it['wellbeing'])
    profile.save(update_fields=['hunger', 'energy', 'wellbeing'])
    return True, f"You ate {it['name']}. Hunger +{it['hunger']}, energy +{it['energy']}.", 0


MAX_BASKET_LINES = 12


def checkout(profile, user, lines, store=None):
    """Pay for a whole basket at once. All of it or none of it: the basket is checked in full before anything is written.

    `lines` is a list of {"key", "qty"}. Duplicate keys are merged. Returns (ok, message, wallet_delta).
    """
    if not isinstance(lines, list) or not 1 <= len(lines) <= MAX_BASKET_LINES:
        return False, 'Your basket is empty or too big.', 0
    want = {}
    for ln in lines:
        if not isinstance(ln, dict):
            return False, 'Bad basket.', 0
        key, qty = ln.get('key'), ln.get('qty')
        it = BY_KEY.get(key) if isinstance(key, str) else None
        if not it:
            return False, 'One of those items is not sold here.', 0
        if store and it['store'] != store:
            return False, f"{it['name']} is not sold in this shop.", 0
        if isinstance(qty, bool) or not isinstance(qty, int) or not 1 <= qty <= MAX_BUY_AT_ONCE:
            return False, f'You can buy 1 to {MAX_BUY_AT_ONCE} of each thing.', 0
        want[key] = want.get(key, 0) + qty
    have = {r.item_key: r for r in InventoryItem.objects.filter(user=user, item_key__in=list(want))}
    for key, qty in want.items():
        if (have[key].qty if key in have else 0) + qty > MAX_OWNED:
            return False, f"Your bag cannot hold more than {MAX_OWNED} {BY_KEY[key]['name']}.", 0
    total = sum(BY_KEY[k]['price'] * q for k, q in want.items())
    if profile.game_wallet < total:
        return False, f'Not enough game cash. Your basket comes to ₦{total:,}.', 0
    profile.game_wallet -= total
    profile.save(update_fields=['game_wallet'])
    for key, qty in want.items():
        if key in have:
            have[key].qty += qty
            have[key].save(update_fields=['qty'])
        else:
            InventoryItem.objects.create(user=user, item_key=key, qty=qty)
    n = sum(want.values())
    return True, f'Paid ₦{total:,} for {n} item{"s" if n != 1 else ""}. They are in your bag.', -total
