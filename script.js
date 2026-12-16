const SUPABASE_URL = "https://xewtvkwiugpprvbodbjn.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_P0fN73qFaduelQR1bl7bpQ_z6KFfGh5";
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

let currentLanguage = "ar";
let activeCategory = "all";
let products = [];
let cart = [];
let favorites = [];
let isSignup = false;
let currentUser = null;
let currentProfile = null;

const $ = (id) => document.getElementById(id);
const grid = $("productsGrid");
const statusMessage = $("statusMessage");

function setMessage(message, isError = false) {
  statusMessage.textContent = message || "";
  statusMessage.style.color = isError ? "#b45309" : "";
}

function money(value) {
  return new Intl.NumberFormat(currentLanguage === "ar" ? "ar-EG" : "en-US", {
    maximumFractionDigits: 2
  }).format(Number(value || 0)) + (currentLanguage === "ar" ? " ج.م" : " EGP");
}

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

/* =====================================
   التنقل بين الرئيسية وصفحة المفضلة
===================================== */

function updatePageView() {
  const isFavoritesPage = window.location.hash === "#favorites";

  document.body.classList.toggle("favorites-page", isFavoritesPage);

  document.querySelectorAll(".nav a").forEach(link => {
    link.classList.toggle(
      "active",
      link.getAttribute("href") === (isFavoritesPage ? "#favorites" : window.location.hash || "#home")
    );
  });

  if (isFavoritesPage) {
    renderFavorites();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

window.addEventListener("hashchange", updatePageView);

document.querySelectorAll('a[href="#favorites"]').forEach(link => {
  link.addEventListener("click", () => {
    setTimeout(updatePageView, 0);
  });
});

document.querySelectorAll('a[href="#home"], a[href="#products"], a[href="#categories"], a[href="#seller"]').forEach(link => {
  link.addEventListener("click", () => {
    setTimeout(updatePageView, 0);
  });
});

/* =====================================
   عرض المنتجات
===================================== */

function renderProducts() {
  const query = $("searchInput").value.trim().toLocaleLowerCase();

  const shown = products.filter(p => {
    const categoryMatch = activeCategory === "all" || p.category === activeCategory;
    const name = String(p.name || "").toLocaleLowerCase();
    const description = String(p.description || "").toLocaleLowerCase();

    return categoryMatch && (!query || name.includes(query) || description.includes(query));
  });

  $("productTotal").textContent = currentLanguage === "ar"
    ? `${shown.length} منتجات`
    : `${shown.length} products`;

  $("emptyMessage").hidden = shown.length !== 0;

  grid.innerHTML = shown.map(p => `
    <article class="product-card" data-details="${escapeHTML(p.id)}" tabindex="0" role="button" aria-label="عرض تفاصيل ${escapeHTML(p.name)}">
      <div class="product-image">
        ${p.image_url
          ? `<img src="${escapeHTML(p.image_url)}" alt="${escapeHTML(p.name)}" loading="lazy" onerror="this.parentElement.querySelector('img')?.remove()">`
          : "🛍️"}

        <button
          class="favorite-toggle favorite-on-image ${isFavorite(p.id) ? "is-favorite" : ""}"
          type="button"
          data-favorite="${escapeHTML(p.id)}"
          aria-label="${isFavorite(p.id) ? "إزالة من المفضلة" : "إضافة للمفضلة"}"
          aria-pressed="${isFavorite(p.id)}"
          title="${isFavorite(p.id) ? "إزالة من المفضلة" : "إضافة للمفضلة"}"
        >${isFavorite(p.id) ? "♥" : "♡"}</button>
      </div>

      <div class="product-info">
        <h3>${escapeHTML(p.name)}</h3>
        <p>${escapeHTML(p.description || (currentLanguage === "ar" ? "منتج مميز على Madely" : "A great product on Madely"))}</p>

        <div class="stock-label">
          ${Number(p.quantity ?? 0) > 0 ? `المتبقي: ${Number(p.quantity)} قطعة` : "نفدت الكمية"}
        </div>

        <div class="product-bottom">
          <span class="price">${money(p.price)}</span>
          <button class="add-cart" data-add="${escapeHTML(p.id)}" ${Number(p.quantity ?? 0) <= 0 ? "disabled" : ""}>
            ${currentLanguage === "ar" ? "أضف للسلة" : "Add to cart"}
          </button>
        </div>
      </div>
    </article>
  `).join("");

  grid.querySelectorAll("[data-add]").forEach(btn => {
    btn.addEventListener("click", e => {
      e.stopPropagation();
      addToCart(btn.dataset.add);
    });
  });

  grid.querySelectorAll("[data-favorite]").forEach(btn => {
    btn.addEventListener("click", e => {
      e.stopPropagation();
      toggleFavorite(btn.dataset.favorite);
    });
  });

  grid.querySelectorAll("[data-details]").forEach(card => {
    const open = () => showProductDetails(card.dataset.details);

    card.addEventListener("click", e => {
      if (!e.target.closest("button")) open();
    });

    card.addEventListener("keydown", e => {
      if ((e.key === "Enter" || e.key === " ") && e.target === card) {
        e.preventDefault();
        open();
      }
    });
  });

  renderFavorites();
}

function isFavorite(id) {
  return favorites.some(item => String(item.product_id) === String(id));
}

/* =====================================
   تحميل المفضلة من Supabase
===================================== */

async function loadFavorites() {
  favorites = [];

  if (!currentUser) {
    renderFavorites();
    return;
  }

  const { data, error } = await db
    .from("favorites")
    .select("product_id")
    .eq("user_id", currentUser.id);

  if (error) {
    $("favoritesMessage").textContent = currentLanguage === "ar"
      ? "تعذر تحميل المفضلة. تأكد من إعدادات جدول favorites."
      : "Could not load favorites. Check the favorites table.";

    renderFavorites();
    return;
  }

  favorites = data || [];
  renderProducts();
}

/* =====================================
   إضافة أو إزالة منتج من المفضلة
===================================== */

async function toggleFavorite(id) {
  if (!currentUser) {
    isSignup = false;
    configureAuthMode();
    openAuth();

    $("authMessage").textContent = currentLanguage === "ar"
      ? "سجّل الدخول أولاً لإضافة المنتجات إلى المفضلة."
      : "Please log in to save favorites.";

    return;
  }

  const alreadySaved = isFavorite(id);

  const button = document.querySelector(`[data-favorite="${CSS.escape(String(id))}"]`);

  if (button) button.disabled = true;

  let result;

  if (alreadySaved) {
    result = await db
      .from("favorites")
      .delete()
      .eq("user_id", currentUser.id)
      .eq("product_id", id);
  } else {
    result = await db
      .from("favorites")
      .insert({
        user_id: currentUser.id,
        product_id: id
      });
  }

  if (result.error) {
    alert(
      (currentLanguage === "ar" ? "تعذر تحديث المفضلة: " : "Could not update favorites: ") +
      result.error.message
    );

    if (button) button.disabled = false;
    return;
  }

  if (alreadySaved) {
    favorites = favorites.filter(item => String(item.product_id) !== String(id));
  } else {
    favorites.push({ product_id: id });
  }

  renderProducts();
}

/* =====================================
   عرض المنتجات المحفوظة فقط
===================================== */

function renderFavorites() {
  const favoritesGrid = $("favoritesGrid");
  if (!favoritesGrid) return;

  const message = $("favoritesMessage");

  if (!currentUser) {
    message.textContent = currentLanguage === "ar"
      ? "سجّل الدخول لحفظ منتجاتك المفضلة وعرضها هنا."
      : "Log in to save and view your favorite products here.";

    favoritesGrid.innerHTML = "";
    $("favoritesEmpty").hidden = true;

    $("favoritesTotal").textContent = currentLanguage === "ar"
      ? "0 منتجات"
      : "0 products";

    return;
  }

  message.textContent = "";

  const savedProducts = favorites
    .map(item => products.find(p => String(p.id) === String(item.product_id)))
    .filter(Boolean);

  $("favoritesTotal").textContent = currentLanguage === "ar"
    ? `${savedProducts.length} منتجات`
    : `${savedProducts.length} products`;

  $("favoritesEmpty").hidden = savedProducts.length !== 0;

  favoritesGrid.innerHTML = savedProducts.map(p => `
    <article class="product-card" data-details="${escapeHTML(p.id)}" tabindex="0" role="button" aria-label="عرض تفاصيل ${escapeHTML(p.name)}">
      <div class="product-image">
        ${p.image_url
          ? `<img src="${escapeHTML(p.image_url)}" alt="${escapeHTML(p.name)}" loading="lazy" onerror="this.parentElement.querySelector('img')?.remove()">`
          : "🛍️"}

        <button
          class="favorite-toggle favorite-on-image is-favorite"
          type="button"
          data-favorite="${escapeHTML(p.id)}"
          aria-label="إزالة من المفضلة"
          aria-pressed="true"
          title="إزالة من المفضلة"
        >♥</button>
      </div>

      <div class="product-info">
        <h3>${escapeHTML(p.name)}</h3>
        <p>${escapeHTML(p.description || "")}</p>

        <div class="product-bottom">
          <span class="price">${money(p.price)}</span>
          <button class="add-cart" data-add="${escapeHTML(p.id)}" ${Number(p.quantity ?? 0) <= 0 ? "disabled" : ""}>
            ${currentLanguage === "ar" ? "أضف للسلة" : "Add to cart"}
          </button>
        </div>
      </div>
    </article>
  `).join("");

  favoritesGrid.querySelectorAll("[data-add]").forEach(btn => {
    btn.addEventListener("click", e => {
      e.stopPropagation();
      addToCart(btn.dataset.add);
    });
  });

  favoritesGrid.querySelectorAll("[data-favorite]").forEach(btn => {
    btn.addEventListener("click", e => {
      e.stopPropagation();
      toggleFavorite(btn.dataset.favorite);
    });
  });

  favoritesGrid.querySelectorAll("[data-details]").forEach(card => {
    card.addEventListener("click", e => {
      if (!e.target.closest("button")) {
        showProductDetails(card.dataset.details);
      }
    });

    card.addEventListener("keydown", e => {
      if ((e.key === "Enter" || e.key === " ") && e.target === card) {
        e.preventDefault();
        showProductDetails(card.dataset.details);
      }
    });
  });
}

/* =====================================
   تفاصيل المنتج
===================================== */

function showProductDetails(id) {
  const p = products.find(item => String(item.id) === String(id));
  if (!p) return;

  $("productDetailsContent").innerHTML = `
    <div class="details-image">
      ${p.image_url ? `<img src="${escapeHTML(p.image_url)}" alt="${escapeHTML(p.name)}">` : "🛍️"}
    </div>

    <h2>${escapeHTML(p.name)}</h2>
    <p class="details-description">${escapeHTML(p.description || "لا يوجد وصف لهذا المنتج.")}</p>
    <p class="details-price">${money(p.price)}</p>
    <p class="stock-label">القطع المتبقية: ${Math.max(0, Number(p.quantity ?? 0))}</p>

    <button class="favorite-toggle ${isFavorite(p.id) ? "is-favorite" : ""}" id="detailsFavorite" type="button">
      ${isFavorite(p.id) ? "♥ إزالة من المفضلة" : "♡ أضف للمفضلة"}
    </button>

    <button class="primary-btn full" id="detailsAddCart" ${Number(p.quantity ?? 0) <= 0 ? "disabled" : ""}>
      أضف للسلة
    </button>
  `;

  $("detailsFavorite").addEventListener("click", async () => {
    await toggleFavorite(p.id);
    if ($("productDetailsDialog").open) showProductDetails(p.id);
  });

  $("detailsAddCart").addEventListener("click", () => {
    addToCart(p.id);
    $("productDetailsDialog").close();
  });

  $("productDetailsDialog").showModal();
}

/* =====================================
   تحميل المنتجات
===================================== */

async function loadProducts() {
  setMessage(currentLanguage === "ar" ? "جاري تحميل المنتجات..." : "Loading products...");

  const { data, error } = await db
    .from("products")
    .select("id,name,description,price,image_url,category,quantity")
    .eq("status", "published")
    .order("created_at", { ascending: false });

  if (error) {
    setMessage(
      currentLanguage === "ar"
        ? "تعذر تحميل المنتجات. تحقق من إعدادات Supabase وسياسات القراءة."
        : "Could not load products. Check Supabase settings and read policies.",
      true
    );

    products = [];
  } else {
    products = data || [];
    setMessage("");
  }

  renderProducts();
}

/* =====================================
   سلة المشتريات
===================================== */

function addToCart(id) {
  const product = products.find(p => String(p.id) === String(id));
  if (!product) return;

  const inCart = cart.filter(item => String(item.id) === String(id)).length;

  if (inCart >= Number(product.quantity ?? 0)) {
    alert("عذرًا، لا توجد كمية إضافية متاحة من هذا المنتج.");
    return;
  }

  cart.push(product);
  $("cartCount").textContent = cart.length;
  renderCart();
}

function renderCart() {
  $("cartItems").innerHTML = cart.length
    ? cart.map((p, i) => `
      <div class="cart-row">
        <span>${escapeHTML(p.name)}</span>
        <b>${money(p.price)}</b>
        <button class="remove-cart" data-index="${i}" aria-label="حذف">×</button>
      </div>
    `).join("")
    : `<p class="muted">السلة فارغة. يرجى اختيار بعض المنتجات لدعم Madely.</p>`;

  const subtotal = cart.reduce((sum, p) => sum + Number(p.price || 0), 0);

  const delivery = document.querySelector('input[name="deliveryMethod"]:checked')?.value === "pickup"
    ? 0
    : 75;

  $("productsSubtotal").textContent = money(subtotal);
  $("deliveryFee").textContent = money(delivery);
  $("cartTotal").textContent = money(subtotal + (cart.length ? delivery : 0));

  $("cartItems").querySelectorAll(".remove-cart").forEach(b => {
    b.addEventListener("click", () => {
      cart.splice(Number(b.dataset.index), 1);
      $("cartCount").textContent = cart.length;
      renderCart();
    });
  });
}

/* =====================================
   اللغة
===================================== */

function applyLanguage() {
  document.documentElement.lang = currentLanguage;
  document.documentElement.dir = currentLanguage === "ar" ? "rtl" : "ltr";

  document.body.classList.toggle("ltr", currentLanguage === "en");

  document.querySelectorAll("[data-ar][data-en]").forEach(el => {
    el.innerHTML = el.dataset[currentLanguage];
  });

  $("searchInput").placeholder = currentLanguage === "ar"
    ? "ابحث عن المنتجات التي تريدها..."
    : "Search for products...";

  $("loginBtn").textContent = currentUser
    ? (currentLanguage === "ar" ? "حسابي / خروج" : "Account / Sign out")
    : (currentLanguage === "ar" ? "دخول / حساب جديد" : "Login / Sign up");

  $("langBtn").textContent = currentLanguage === "ar" ? "EN" : "عربي";

  renderProducts();
}

/* =====================================
   تسجيل الدخول والجلسة
===================================== */

async function refreshSession() {
  const { data: { session } } = await db.auth.getSession();

  currentUser = session?.user || null;

  if (currentUser) {
    const { data } = await db
      .from("profiles")
      .select("id,full_name,account_type")
      .eq("id", currentUser.id)
      .maybeSingle();

    currentProfile = data || null;
  } else {
    currentProfile = null;
  }

  favorites = [];
  applyLanguage();
  await loadFavorites();
}

function openAuth() {
  $("authMessage").textContent = "";
  $("authDialog").showModal();
}

function configureAuthMode() {
  $("authTitle").textContent = isSignup ? "إنشاء حساب جديد" : "تسجيل الدخول";
  $("authHint").textContent = isSignup ? "أنشئ حسابك على Madely." : "أدخل بيانات حسابك للمتابعة.";
  $("nameField").hidden = !isSignup;
  $("roleField").hidden = !isSignup;
  $("fullName").required = isSignup;
  $("authSubmit").textContent = isSignup ? "إنشاء الحساب" : "دخول";
  $("switchText").textContent = isSignup ? "لديك حساب بالفعل؟" : "ليس لديك حساب؟";
  $("switchAuth").textContent = isSignup ? "تسجيل الدخول" : "إنشاء حساب";
}

$("switchAuth").addEventListener("click", () => {
  isSignup = !isSignup;
  configureAuthMode();
});

$("authForm").addEventListener("submit", async e => {
  e.preventDefault();
  $("authMessage").textContent = "جارٍ التنفيذ...";

  const email = $("email").value.trim();
  const password = $("password").value;

  let result;

  if (isSignup) {
    result = await db.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: $("fullName").value.trim(),
          account_type: $("accountType").value
        }
      }
    });
  } else {
    result = await db.auth.signInWithPassword({ email, password });
  }

  if (result.error) {
    $("authMessage").textContent = result.error.message;
    return;
  }

  if (isSignup) {
    $("authMessage").textContent =
      "تم إنشاء الحساب. إذا طُلب منك تأكيد البريد، افتح رسالة التأكيد ثم سجّل الدخول.";
  } else {
    $("authMessage").textContent = "تم تسجيل الدخول بنجاح.";
    await refreshSession();
    setTimeout(() => $("authDialog").close(), 700);
  }
});

$("loginBtn").addEventListener("click", async () => {
  if (currentUser) {
    if (confirm("هل تريد تسجيل الخروج؟")) {
      await db.auth.signOut();
      await refreshSession();
    }
  } else {
    isSignup = false;
    configureAuthMode();
    openAuth();
  }
});

/* =====================================
   إضافة المنتجات للبائع
===================================== */

$("sellerBtn").addEventListener("click", async () => {
  if (!currentUser) {
    isSignup = false;
    configureAuthMode();
    openAuth();
    $("authMessage").textContent = "سجّل الدخول أولًا بحساب بائع.";
    return;
  }

  if (!currentProfile || currentProfile.account_type !== "seller") {
    alert("هذا الحساب ليس حساب بائع. سجّل بحساب account_type الخاص به seller.");
    return;
  }

  $("productMessage").textContent = "";
  $("productDialog").showModal();
});

$("productForm").addEventListener("submit", async e => {
  e.preventDefault();
  $("productMessage").textContent = "جارٍ إرسال المنتج...";

  const row = {
    seller_id: currentUser.id,
    name: $("productName").value.trim(),
    description: $("productDescription").value.trim(),
    price: Number($("productPrice").value),
    quantity: Number($("productQuantity").value),
    category: $("productCategory").value,
    image_url: $("productImage").value.trim() || null,
    status: "pending"
  };

  const { error } = await db.from("products").insert(row);

  if (error) {
    $("productMessage").textContent = "تعذر إضافة المنتج: " + error.message;
    return;
  }

  $("productMessage").textContent = "تم إرسال المنتج للمراجعة بنجاح. سيظهر بعد الموافقة عليه.";
  $("productForm").reset();
});

/* =====================================
   البحث والأقسام
===================================== */

$("searchInput").addEventListener("input", renderProducts);

document.querySelectorAll(".category").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelector(".category.active")?.classList.remove("active");
    btn.classList.add("active");
    activeCategory = btn.dataset.category;
    renderProducts();
  });
});

/* =====================================
   تغيير اللغة والسلة
===================================== */

$("langBtn").addEventListener("click", () => {
  currentLanguage = currentLanguage === "ar" ? "en" : "ar";
  applyLanguage();
});

$("cartBtn").addEventListener("click", () => {
  renderCart();
  $("cartDialog").showModal();
});

document.querySelectorAll('input[name="deliveryMethod"]').forEach(input => {
  input.addEventListener("change", renderCart);
});

/* =====================================
   إتمام الطلب
===================================== */

$("checkoutButton").addEventListener("click", async () => {
  const button = $("checkoutButton");
  const message = $("checkoutMessage");

  if (!cart.length) {
    message.textContent = "السلة فارغة.";
    return;
  }

  if (!currentUser) {
    message.textContent = "يرجى تسجيل الدخول أولاً قبل إرسال الطلب.";
    return;
  }

  if (!currentProfile || !["buyer", "seller"].includes(currentProfile.account_type)) {
    message.textContent = "تعذر تحديد نوع حسابك. سجّل الخروج ثم ادخل مرة أخرى.";
    return;
  }

  const customerName = $("customerName").value.trim();
  const phone = $("customerPhone").value.trim();
  const address = $("customerAddress").value.trim();

  const deliveryMethod = document.querySelector('input[name="deliveryMethod"]:checked')?.value;
  const payment = document.querySelector('input[name="paymentMethod"]:checked')?.value;

  if (!customerName || !phone) {
    message.textContent = "يرجى إدخال الاسم ورقم الهاتف.";
    return;
  }

  if (deliveryMethod === "delivery" && !address) {
    message.textContent = "يرجى إدخال عنوان التوصيل بالتفصيل.";
    return;
  }

  if (deliveryMethod !== "delivery" && deliveryMethod !== "pickup") {
    message.textContent = "يرجى اختيار طريقة استلام صحيحة.";
    return;
  }

  if (payment !== "cod") {
    message.textContent = "الدفع الإلكتروني غير مفعّل حالياً. اختر الدفع عند الاستلام.";
    return;
  }

  const quantities = new Map();

  for (const product of cart) {
    const id = Number(product.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
      message.textContent = "تعذر قراءة أحد المنتجات في السلة. أفرغ السلة وأضف المنتجات مرة أخرى.";
      return;
    }

    quantities.set(id, (quantities.get(id) || 0) + 1);
  }

  const items = Array.from(quantities, ([product_id, quantity]) => ({
    product_id,
    quantity
  }));

  button.disabled = true;
  button.textContent = "جارٍ إرسال الطلب...";
  message.textContent = "جارٍ التحقق من الكميات وحفظ طلبك...";

  try {
    const { data, error } = await db.rpc("place_order", {
      p_customer_name: customerName,
      p_phone: phone,
      p_address: address,
      p_delivery_method: deliveryMethod,
      p_items: items
    });

    if (error) throw error;

    if (!data || data.success !== true || !data.order_id) {
      throw new Error("لم نتلقَّ تأكيداً واضحاً من قاعدة البيانات. تحقق من الطلبات قبل إعادة المحاولة.");
    }

    cart = [];
    $("cartCount").textContent = "0";
    renderCart();

    message.textContent =
      `تم إرسال طلبك بنجاح! رقم الطلب: ${data.order_id} — الإجمالي: ${money(data.total)}. الدفع عند الاستلام.`;

    await loadProducts();
  } catch (error) {
    console.error("Checkout error:", error);
    message.textContent = "تعذر إتمام الطلب: " + (error?.message || "حدث خطأ غير متوقع");
  } finally {
    button.disabled = false;
    button.textContent = "إرسال الطلب";
  }
});

$("clearCart").addEventListener("click", () => {
  cart = [];
  $("cartCount").textContent = "0";
  renderCart();
});

/* =====================================
   مراقبة تسجيل الدخول وبدء الموقع
===================================== */

db.auth.onAuthStateChange(() => {
  setTimeout(refreshSession, 0);
});

configureAuthMode();
updatePageView();
refreshSession().then(loadProducts);
