// ====== CONFIGURA TU NÚMERO DE WHATSAPP ======
const WSP_NUMBER = "51910006174"; // SIN +

// ====== LISTA DE CREMAS OFICIALES ======
const CREMAS = [
  "Mayonesa",
  "Vinagreta",
  "Ají",
  "Ketchup",
  "Mostaza"
];

// Máximo permitido por cada crema
const MAX_CREMA = 2;

// ====== GA4 helper (para enviar eventos de Analytics) ======
function gaSafeEvent(name, params = {}) {
  if (typeof gtag === "function") {
    try {
      gtag("event", name, params);
    } catch (_) {}
  } else {
    console.log("[GA4]", name, params);
  }
}

/* ====== Realtime Admin (entre pestañas del mismo dominio) ====== */
// FIX móvil: BroadcastChannel no está disponible en todos los navegadores/contextos.
// Si falla, el carrito sigue funcionando normalmente usando localStorage como respaldo.
let bc = null;

try {
  if (typeof window !== "undefined" && "BroadcastChannel" in window) {
    bc = new BroadcastChannel("malcas_realtime");
  }
} catch (e) {
  bc = null;
  console.warn("[RT] BroadcastChannel no disponible", e);
}

function emit(type, payload) {
  const msg = { type, payload, at: Date.now() };

  if (bc) {
    try {
      bc.postMessage(msg);
    } catch (e) {
      console.warn("[RT] BC postMessage falló", e);
    }
  }

  try {
    localStorage.setItem("__malcas_bus__", JSON.stringify(msg));
    localStorage.removeItem("__malcas_bus__");
  } catch (e) {
    console.warn("[RT] storage fallback falló", e);
  }
}

function emitCart() {
  emit("cart_update", { cart, subtotal: subtotal() });
}

function saveOrderLocally(order) {
  const key = "malcas_orders";
  let list = [];

  try {
    list = JSON.parse(localStorage.getItem(key) || "[]");
  } catch (_) {}

  if (!Array.isArray(list)) list = [];
  list.unshift(order);

  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch (e) {
    console.warn("No se pudo guardar el pedido localmente", e);
  }

  emit("order_new", order);
}

/* ====== UTILIDADES ====== */
const $ = (q, ctx = document) => ctx.querySelector(q);
const $$ = (q, ctx = document) => Array.from(ctx.querySelectorAll(q));
const money = n => `S/ ${Number(n).toFixed(2)}`;

/* ====== ESTADO DEL CARRITO ====== */
let cart = [];
let cartStep = 1;
let cartReturnFocus = null;
const DELIVERY = 0;

try {
  const saved = localStorage.getItem("malcas_cart");
  if (saved) cart = JSON.parse(saved);
  if (!Array.isArray(cart)) cart = [];
} catch (_) {
  cart = [];
}

const saveCart = () => {
  try {
    localStorage.setItem("malcas_cart", JSON.stringify(cart));
  } catch (e) {
    console.warn("No se pudo guardar el carrito en este navegador", e);
  }
};

/* ====== LIMPIAR CREMAS ANTIGUAS ====== */
function limpiarCremasAntiguas() {
  cart = cart.map(item => {
    const nuevasCremas = {};

    if (item.cremas) {
      CREMAS.forEach(crema => {
        let cantidad = Math.floor(Number(item.cremas[crema] || 0));
        if (!Number.isFinite(cantidad)) cantidad = 0;

        if (cantidad > MAX_CREMA) cantidad = MAX_CREMA;
        if (cantidad < 0) cantidad = 0;

        if (cantidad > 0) {
          nuevasCremas[crema] = cantidad;
        }
      });
    }

    return {
      ...item,
      cremas: nuevasCremas
    };
  });

  saveCart();
}

/* ====== FILTROS / BUSCADOR ====== */
let currentFilter = "all";
let currentSearch = "";

/* ====== helpers WhatsApp ====== */
const MAX_MSG = 1200;

function isMobile() {
  return /Android|iPhone|iPad|iPod|Opera Mini|IEMobile/i.test(navigator.userAgent);
}

function clampMsg(txt, max = MAX_MSG) {
  if (!txt) return "";
  return txt.length <= max ? txt : txt.slice(0, max - 20) + "… (mensaje resumido)";
}

let clicking = false;

function openWhatsApp(rawText) {
  if (clicking) return;
  clicking = true;

  const phone = WSP_NUMBER.replace(/\D/g, "");
  const msg = encodeURIComponent(clampMsg(rawText));

  if (isMobile()) {
    location.href = `whatsapp://send?phone=${phone}&text=${msg}`;

    setTimeout(() => {
      location.href = `https://api.whatsapp.com/send?phone=${phone}&text=${msg}`;
    }, 800);
  } else {
    location.href = `https://web.whatsapp.com/send?phone=${phone}&text=${msg}`;

    setTimeout(() => {
      location.href = `https://api.whatsapp.com/send?phone=${phone}&text=${msg}`;
    }, 1200);
  }

  setTimeout(() => {
    clicking = false;
  }, 2500);
}

/* ====== INICIAL ====== */
window.addEventListener("DOMContentLoaded", () => {
  // Sincroniza los precios de carritos guardados antes de una actualización de carta.
  const productosActuales = new Map(
    $$(".card[data-name][data-price]")
      .filter(card => card.querySelector(".add-btn:not([disabled])"))
      .map(card => [card.dataset.name, {
        price: Number(card.dataset.price),
        img: card.querySelector("img")?.getAttribute("src") || ""
      }])
  );
  cart = cart.filter(item => item && productosActuales.has(item.name) &&
    Number.isSafeInteger(Number(item.qty)) && Number(item.qty) > 0)
    .map(item => ({
      ...item, ...productosActuales.get(item.name), qty: Number(item.qty)
    }))
    .filter(item => Number.isFinite(item.price) && item.price >= 0);

  limpiarCremasAntiguas();

  const yearEl = $("#year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  const directMsg = "Hola, deseo hacer un pedido. ¿Me ayudan por favor? 😄";
  const numero = WSP_NUMBER.replace(/\D/g, "");

  const directLink = isMobile()
    ? `https://api.whatsapp.com/send?phone=${numero}&text=${encodeURIComponent(directMsg)}`
    : `https://web.whatsapp.com/send?phone=${numero}&text=${encodeURIComponent(directMsg)}`;

  const wspDirect = $("#whatsapp-direct");
  const wspFloat = $("#wsp-float");

  if (wspDirect) wspDirect.href = directLink;
  if (wspFloat) wspFloat.href = directLink;

  // Filtros
  $$(".chip").forEach(ch => {
    ch.addEventListener("click", () => {
      $$(".chip").forEach(c => c.classList.remove("active"));
      ch.classList.add("active");
      currentFilter = ch.dataset.filter || "all";
      applyFilters();
    });
  });

  // Búsqueda
  const searchInput = $("#search");
  if (searchInput) {
    searchInput.addEventListener("input", e => {
      currentSearch = e.target.value.trim().toLowerCase();
      applyFilters();
    });
  }

  // Agregar al carrito
  $$(".add-btn:not([disabled])").forEach(btn => {
    btn.addEventListener("click", () => {
      const card = btn.closest(".card");
      if (!card || sending || btn.disabled) return;

      const item = {
        name: card.dataset.name,
        price: Number(card.dataset.price),
        img: card.querySelector("img")?.getAttribute("src") || "",
        qty: 1,
        cremas: {}
      };

      addToCart(item);
    });
  });

  // Drawer carrito
  $("#openCart")?.addEventListener("click", openCart);
  $("#closeCart")?.addEventListener("click", closeCart);
  $("#overlay")?.addEventListener("click", closeCart);
  $("#continueShopping")?.addEventListener("click", closeCart);
  $("#cartNext")?.addEventListener("click", () => { if (!sending && cart.length) setCartStep(2, true); });
  $("#cartBack")?.addEventListener("click", () => { if (!sending) setCartStep(1, true); });
  document.addEventListener("keydown", handleCartKeyboard);

  // Enviar por WhatsApp
  const sendBtn = $("#sendWhatsApp");
  if (sendBtn) sendBtn.addEventListener("click", e => sendWhatsApp(e));

  // Quitar resaltado rojo al escribir
  ["#cliente", "#direccion"].forEach(sel => {
    const el = $(sel);
    if (el) {
      el.addEventListener("input", () => { el.classList.remove("invalid"); el.removeAttribute("aria-invalid"); });
    }
  });

  $$('.pago-opciones input[name="pago"]').forEach(r => {
    r.addEventListener("change", () => {
      const grp = r.closest(".pago-opciones");
      grp?.classList.remove("invalid");
    });
  });

  renderCart();
  emitCart();
});

/* ====== FILTRAR ====== */
function applyFilters() {
  $$("#product-grid .card").forEach(c => {
    const byCat = currentFilter === "all" || c.dataset.cat === currentFilter;
    const byText = c.dataset.name.toLowerCase().includes(currentSearch);
    c.style.display = byCat && byText ? "" : "none";
  });
}

/* ====== CARRITO ====== */
function addToCart(item) {
  const idx = cart.findIndex(p => p.name === item.name);

  if (idx > -1) {
    cart[idx].qty++;
    cart[idx].price = item.price;
    if (!cart[idx].cremas) cart[idx].cremas = {};
  } else {
    cart.push(item);
  }

  limpiarCremasAntiguas();
  saveCart();
  renderCart();
  emitCart();
  openCart();

  gaSafeEvent("add_to_cart", {
    currency: "PEN",
    value: item.price,
    items: [{ item_name: item.name, price: item.price, quantity: 1 }]
  });
}

function removeFromCart(name) {
  cart = cart.filter(p => p.name !== name);
  saveCart();
  renderCart();
  emitCart();
}

function changeQty(name, delta) {
  const it = cart.find(p => p.name === name);
  if (!it) return;

  it.qty += delta;

  if (it.qty <= 0) {
    removeFromCart(it.name);
    return;
  }

  saveCart();
  renderCart();
  emitCart();
}

function cambiarCrema(name, crema, delta) {
  const item = cart.find(p => p.name === name);
  if (!item) return;

  if (!CREMAS.includes(crema)) return;
  if (!item.cremas) item.cremas = {};

  const actual = Number(item.cremas[crema] || 0);

  // Si quiere aumentar y ya está en 2, no deja subir más
  if (delta > 0 && actual >= MAX_CREMA) {
    item.cremas[crema] = MAX_CREMA;
    saveCart();
    renderCart();
    emitCart();
    return;
  }

  let nuevo = actual + delta;

  if (nuevo <= 0) {
    delete item.cremas[crema];
  } else {
    item.cremas[crema] = Math.min(nuevo, MAX_CREMA);
  }

  limpiarCremasAntiguas();
  saveCart();
  renderCart();
  emitCart();
}

function subtotal() {
  return cart.reduce((s, p) => s + p.price * p.qty, 0);
}

const escapeCart = value => String(value ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[c]));

function creamText(p) {
  return CREMAS.filter(c => p.cremas?.[c] > 0)
    .map(c => c + " ×" + p.cremas[c]).join(", ");
}

function setCartStep(step, moveFocus = false) {
  cartStep = step === 2 && cart.length ? 2 : 1;
  const details = cartStep === 2;
  $("#cart-step-products").hidden = details;
  $("#cart-step-details").hidden = !details;
  $("#cartNext").hidden = details;
  $("#sendWhatsApp").hidden = !details;
  $("#cart-title").textContent = details ? "Finalizar pedido" : "Tu pedido";
  $("#cart-step-caption").textContent = "Paso " + cartStep + " de 2";
  const products = $("#cart-progress-products");
  const payment = $("#cart-progress-details");
  products.classList.toggle("is-complete", details);
  products.removeAttribute("aria-current");
  payment.removeAttribute("aria-current");
  (details ? payment : products).setAttribute("aria-current", "step");
  $("#cart-scroll").scrollTop = 0;
  if (moveFocus) {
    (details ? $("#cartBack") : $("#continueShopping"))?.focus({ preventScroll: true });
  }
}

function renderCart() {
  limpiarCremasAntiguas();

  const count = cart.reduce((s, p) => s + p.qty, 0);
  const countEl = $("#cart-count");
  if (countEl) countEl.textContent = count;
  $("#cart-product-count").textContent = count + (count === 1 ? " producto" : " productos");

  const list = $("#cart-items");
  if (!list) return;
  const scroll = $("#cart-scroll");
  const scrollTop = scroll.scrollTop;
  const expanded = new Set($$("details[open]", list).map(el => el.dataset.product));
  const focused = document.activeElement;
  const focusData = focused && list.contains(focused) && focused.dataset
    ? { ...focused.dataset } : null;
  list.innerHTML = "";

  if (!cart.length) {
    list.innerHTML = '<div class="cart-empty"><span aria-hidden="true" style="font-size:30px">🛒</span><strong>Tu carrito está vacío</strong><p>Agrega tus platos favoritos del menú.</p></div>';
  } else {
    cart.forEach(p => {
      const name = escapeCart(p.name);
      const sum = CREMAS.reduce((s, c) => s + Number(p.cremas?.[c] || 0), 0);
      const row = document.createElement("div");
      row.className = "ci ci-pro";
      row.innerHTML = `
        <img src="${escapeCart(p.img)}" alt="" class="ci-img">
        <div class="ci-content">
          <div class="ci-top">
            <h5>${name}</h5>
            <small>${money(p.price)} por unidad</small>
          </div>
        </div>
        <div class="cart-product-actions">
          <div class="qty" role="group" aria-label="Cantidad de ${name}">
            <button type="button" data-action="minus" data-product="${name}" aria-label="Disminuir cantidad de ${name}">−</button>
            <strong>${p.qty}</strong>
            <button type="button" data-action="plus" data-product="${name}" aria-label="Aumentar cantidad de ${name}">+</button>
          </div>
          <button type="button" class="cart-remove" data-action="remove" data-product="${name}" aria-label="Quitar ${name}">Quitar</button>
          <strong class="cart-line-total">${money(p.price * p.qty)}</strong>
        </div>
        <details class="cremas-box" data-product="${name}" ${expanded.has(p.name) ? "open" : ""}>
          <summary data-action="creams" data-product="${name}">
            <span>🥣 Personalizar cremas</span>
            <span class="crema-summary-end">${sum ? sum + " elegidas" : "Opcional"}</span>
          </summary>
          <div class="cremas-grid">
            ${CREMAS.map(crema => {
              const n = p.cremas?.[crema] || 0;
              const c = escapeCart(crema);
              return `<div class="crema-row">
                <span>${c}</span>
                <div class="crema-controls" role="group" aria-label="${c}">
                  <button type="button" class="crema-minus" data-action="cream-minus" data-product="${name}" data-crema="${c}" aria-label="Quitar ${c}" ${n === 0 ? "disabled" : ""}>−</button>
                  <strong>${n}</strong>
                  <button type="button" class="crema-plus" data-action="cream-plus" data-product="${name}" data-crema="${c}" aria-label="Agregar ${c}" ${n >= MAX_CREMA ? "disabled" : ""}>+</button>
                </div>
              </div>`;
            }).join("")}
          </div>
          <small class="cremas-limit">Máximo 2 por cada crema</small>
        </details>`;

      row.querySelectorAll("button[data-action]").forEach(btn => {
        btn.addEventListener("click", () => {
          if (sending) return;
          const action = btn.dataset.action;
          if (action === "minus") changeQty(p.name, -1);
          if (action === "plus") changeQty(p.name, 1);
          if (action === "remove") removeFromCart(p.name);
          if (action === "cream-minus") cambiarCrema(p.name, btn.dataset.crema, -1);
          if (action === "cream-plus") cambiarCrema(p.name, btn.dataset.crema, 1);
        });
      });
      list.appendChild(row);
    });
  }

  $("#cart-review-list").innerHTML = cart.map(p =>
    `<div class="cart-review-row"><span>${p.qty} × ${escapeCart(p.name)}<small>${escapeCart(creamText(p) || "Sin cremas")}</small></span><strong>${money(p.price * p.qty)}</strong></div>`
  ).join("");

  $("#subtotal").textContent = money(subtotal());
  $("#delivery").textContent = "Gratis";
  $("#grand").textContent = money(subtotal() + DELIVERY);
  $("#cartNext").disabled = !cart.length || sending;
  $("#sendWhatsApp").disabled = !cart.length || sending;
  if (!cart.length && cartStep === 2) setCartStep(1);
  else scroll.scrollTop = scrollTop;

  if (focusData) {
    const target = $$("[data-action]", list).find(el =>
      el.dataset.product === focusData.product &&
      el.dataset.action === focusData.action &&
      el.dataset.crema === focusData.crema && !el.disabled);
    if (target) target.focus({ preventScroll: true });
    else if (focusData.action?.startsWith("cream-")) {
      $$("summary", list).find(el => el.dataset.product === focusData.product)?.focus({ preventScroll: true });
    } else $("#continueShopping")?.focus({ preventScroll: true });
  }
}

function openCart() {
  const panel = $("#cart");
  if (!panel || panel.classList.contains("open")) return;
  cartReturnFocus = document.activeElement;
  setCartStep(1);
  panel.removeAttribute("inert");
  panel.setAttribute("aria-hidden", "false");
  panel.classList.add("open");
  $("#overlay")?.classList.add("show");
  document.body.classList.add("body-lock");
  $("#openCart")?.setAttribute("aria-expanded", "true");
  $("#closeCart")?.focus({ preventScroll: true });

  const items = cart.map(p => ({ item_name: p.name, price: p.price, quantity: p.qty }));
  gaSafeEvent("begin_checkout", { currency: "PEN", value: subtotal(), items });
}

function closeCart() {
  const panel = $("#cart");
  if (sending || !panel?.classList.contains("open")) return;
  panel.classList.remove("open");
  $("#overlay")?.classList.remove("show");
  document.body.classList.remove("body-lock");
  $("#openCart")?.setAttribute("aria-expanded", "false");
  if (cartReturnFocus && !panel.contains(cartReturnFocus) && cartReturnFocus.isConnected) {
    cartReturnFocus.focus({ preventScroll: true });
  } else $("#openCart")?.focus({ preventScroll: true });
  panel.setAttribute("aria-hidden", "true");
  panel.setAttribute("inert", "");
}

function handleCartKeyboard(event) {
  const panel = $("#cart");
  if (!panel?.classList.contains("open")) return;
  if (event.key === "Escape") { event.preventDefault(); closeCart(); return; }
  if (event.key !== "Tab") return;
  const focusable = $$("button:not(:disabled), input:not(:disabled), summary", panel)
    .filter(el => el.getClientRects().length > 0);
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (!first) return;
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault(); last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault(); first.focus();
  }
}

/* ====== ENVIAR PEDIDO A WHATSAPP Y GUARDAR EN BACKEND ====== */
let sending = false;

function sendWhatsApp(e) {
  if (e && typeof e.preventDefault === "function") e.preventDefault();
  if (sending) return;
  if (cartStep !== 2) { if (cart.length) setCartStep(2, true); return; }

  limpiarCremasAntiguas();

  const nombreEl = $("#cliente");
  const dirEl = $("#direccion");
  const pagoSel = document.querySelector('input[name="pago"]:checked');

  const nombre = (nombreEl?.value || "").trim();
  const direccion = (dirEl?.value || "").trim();
  const pago = ["Yape", "Plin", "Visa"].includes(pagoSel?.value) ? pagoSel.value : "";

  if (cart.length === 0) {
    alert("Tu carrito está vacío. Agrega algún producto antes de enviar el pedido.");
    return;
  }

  nombreEl?.classList.remove("invalid");
  nombreEl?.removeAttribute("aria-invalid");
  dirEl?.classList.remove("invalid");
  dirEl?.removeAttribute("aria-invalid");

  const pagoGroup = document.querySelector(".pago-opciones");
  pagoGroup?.classList.remove("invalid");

  let error = false;

  if (!nombre) {
    nombreEl?.classList.add("invalid");
    nombreEl?.setAttribute("aria-invalid", "true");
    if (!error) nombreEl?.focus();
    error = true;
  }

  if (!direccion) {
    dirEl?.classList.add("invalid");
    dirEl?.setAttribute("aria-invalid", "true");
    if (!error) dirEl?.focus();
    error = true;
  }

  if (!pago) {
    pagoGroup?.classList.add("invalid");
    if (!error) {
      pagoGroup?.querySelector("input")?.focus({ preventScroll: true });
      pagoGroup?.scrollIntoView({
        behavior: "smooth",
        block: "center"
      });
    }
    error = true;
  }

  if (error) {
    alert("Completa los datos del carrito (nombre, dirección y método de pago) para enviar por WhatsApp.");
    return;
  }

  const productosDetalle = cart.map(p => {
    const cremasSeleccionadas =
      p.cremas && Object.keys(p.cremas).length > 0
        ? Object.entries(p.cremas)
            .filter(([crema]) => CREMAS.includes(crema))
            .map(([crema, cantidad]) => `   - ${crema} x${cantidad}`)
            .join("\n")
        : "   - Sin cremas";

    return `🍗 ${p.qty}x ${p.name} - ${money(p.price * p.qty)}
🥣 Cremas:
${cremasSeleccionadas}`;
  }).join("\n\n");

  const productos = cart.map(p => {
    const cremasTxt =
      p.cremas && Object.keys(p.cremas).length > 0
        ? Object.entries(p.cremas)
            .filter(([crema]) => CREMAS.includes(crema))
            .map(([crema, cantidad]) => `${crema} x${cantidad}`)
            .join(" / ")
        : "Sin cremas";

    return `${p.qty}x ${p.name} (${cremasTxt})`;
  }).join(", ");

  const total = subtotal().toFixed(2);

  const msg =
`🐔 *Nuevo Pedido de Pollería Malca’s*

👤 Nombre: ${nombre}
📍 Dirección: ${direccion}
💳 Pago: ${pago}

🛒 *Productos:*
${productosDetalle}

💰 *Total:* S/ ${total}

Quedo pendiente de la confirmación de mi pedido 😊`;

  const order = {
    id: "ORD-" + Date.now(),
    created_at: new Date().toISOString(),
    nombre,
    direccion,
    pago,
    items: cart.map(p => ({
      name: p.name,
      price: p.price,
      qty: p.qty,
      cremas: p.cremas || {}
    })),
    productos,
    total: Number(total)
  };

  saveOrderLocally(order);

  const items = cart.map(p => ({
    item_name: p.name,
    price: p.price,
    quantity: p.qty
  }));

  gaSafeEvent("purchase", {
    transaction_id: order.id,
    currency: "PEN",
    value: subtotal(),
    items
  });

  sending = true;

  const btn = $("#sendWhatsApp");
  const oldTxt = btn?.innerHTML;

  $("#cartBack").disabled = true;
  $("#closeCart").disabled = true;
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Enviando…";
  }

  fetch("https://pollosmalcas.xyz/backend/guardar_pedido.php", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      nombre,
      direccion,
      pago,
      productos,
      total
    })
  })
    .then(r => r.text())
    .catch(err => console.error("Error al guardar pedido:", err))
    .finally(() => {
      openWhatsApp(msg);

      cart = [];
      sending = false;
      $("#cartBack").disabled = false;
      $("#closeCart").disabled = false;
      if (btn) btn.innerHTML = oldTxt || "Enviar pedido por WhatsApp";
      saveCart();
      renderCart();
      emitCart();
    });
}

