
let currentLanguage = "ar";
let activeCategory = "all";
let cart = [];
let products = [];
let isLoading = true;
let loadError = false;

const grid = document.getElementById("productsGrid");
const searchInput = document.getElementById("searchInput");
const emptyMessage = document.getElementById("emptyMessage");
const productTotal = document.getElementById("productTotal");

// تحميل المنتجات من Supabase
async function loadProducts() {
  isLoading = true;
  loadError = false;
  renderProducts();

  try {
    if (!window.supabaseClient) {
      throw new Error("Supabase client is not connected");
    }

    const { data, error } = await window.supabaseClient
      .from("products")
      .select("id, seller_id, name, description, price, image_url, category, status")
      .eq("status", "published")
      .order("created_at", { ascending: false });

    if (error) throw error;

    products = (data || []).map(product => ({
      ...product,
      en: product.name,
      seller: "Madely Seller",
      image: product.image_url || ""
    }));

  } catch (error) {
    console.error("Products loading error:", error);
    products = [];
    loadError = true;
  }

  isLoading = false;
  renderProducts();
}

// عرض المنتجات
function renderProducts() {
  if (!grid) return;

  if (isLoading) {
    grid.innerHTML = "";
    emptyMessage.hidden = false;
    emptyMessage.textContent =
      currentLanguage === "ar"
        ? "جاري تحميل المنتجات..."
        : "Loading products...";

    productTotal.textContent = "";
    return;
  }

  if (loadError) {
    grid.innerHTML = "";
    emptyMessage.hidden = false;
    emptyMessage.textContent =
      currentLanguage === "ar"
        ? "حدث خطأ أثناء تحميل المنتجات. حاول تحديث الصفحة."
        : "Could not load products. Please refresh the page.";

    productTotal.textContent = "";
    return;
  }

  const query = searchInput.value.toLowerCase().trim();

  const filtered = products.filter(product => {
    const name = String(product.name || "").toLowerCase();
    const seller = String(product.seller || "").toLowerCase();

    const matchesCategory =
      activeCategory === "all" ||
      product.category === activeCategory;

    const matchesSearch =
      name.includes(query) ||
      seller.includes(query);

    return matchesCategory && matchesSearch;
  });

  grid.innerHTML = filtered.map(product => `
    <article class="product-card">
      ${
        product.image
          ? `<img class="product-image"
                  src="${escapeHTML(product.image)}"
                  alt="${escapeHTML(product.name)}"
                  loading="lazy">`
          : `<div class="product-image"></div>`
      }

      <div class="product-info">
        <span class="product-category">
          ${currentLanguage === "ar" ? "منتج" : "Product"}
        </span>

        <h3>${escapeHTML(product.name)}</h3>

        <p class="seller-name">
          ${currentLanguage === "ar" ? "البائع:" : "Seller:"}
          ${escapeHTML(product.seller)}
        </p>

        <div class="product-bottom">
          <span class="product-price">
            ${Number(product.price).toLocaleString()}
            ${currentLanguage === "ar" ? "جنيه" : "EGP"}
          </span>

          <button class="add-cart" data-id="${product.id}">
            ${currentLanguage === "ar" ? "أضف للسلة +" : "Add to Cart +"}
          </button>
        </div>
      </div>
    </article>
  `).join("");

  emptyMessage.hidden = filtered.length !== 0;

  if (filtered.length === 0) {
    emptyMessage.textContent =
      currentLanguage === "ar"
        ? (products.length === 0
            ? "لا توجد منتجات حالياً. كن أول من ينشر منتجه على Madely!"
            : "لا توجد منتجات تطابق بحثك.")
        : (products.length === 0
            ? "No products yet. Be the first to publish on Madely!"
            : "No products match your search.");
  }

  productTotal.textContent =
    currentLanguage === "ar"
      ? `${filtered.length} منتجات`
      : `${filtered.length} Products`;
}

// حماية النصوص قبل عرضها في HTML
function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

// تحديث السلة
function updateCart() {
  document.getElementById("cartCount").textContent = cart.length;
}

// إضافة منتج للسلة
grid.addEventListener("click", event => {
  const button = event.target.closest(".add-cart");
  if (!button) return;

  const product = products.find(
    item => String(item.id) === button.dataset.id
  );

  if (!product) return;

  cart.push(product);
  updateCart();

  button.textContent =
    currentLanguage === "ar" ? "تمت الإضافة ✓" : "Added ✓";

  setTimeout(renderProducts, 800);
});

// البحث
searchInput.addEventListener("input", renderProducts);

// الأقسام
document.querySelectorAll(".category").forEach(button => {
  button.addEventListener("click", () => {
    activeCategory = button.dataset.category;

    document.querySelectorAll(".category").forEach(item => {
      item.classList.remove("active");
    });

    button.classList.add("active");
    renderProducts();
  });
});

// تغيير اللغة
document.getElementById("langBtn").addEventListener("click", () => {
  currentLanguage = currentLanguage === "ar" ? "en" : "ar";

  document.documentElement.lang = currentLanguage;
  document.documentElement.dir =
    currentLanguage === "ar" ? "rtl" : "ltr";

  document.getElementById("langBtn").textContent =
    currentLanguage === "ar" ? "EN" : "AR";

  document.querySelectorAll("[data-ar]").forEach(element => {
    const value = element.dataset[currentLanguage];

    if (value !== undefined) {
      element.innerHTML = value;
    }
  });

  searchInput.placeholder =
    currentLanguage === "ar"
      ? "ابحث عن المنتجات التي تريدها..."
      : "Search for products...";

  renderProducts();
});

// تسجيل الدخول
document.getElementById("loginBtn").addEventListener("click", () => {
  alert(
    currentLanguage === "ar"
      ? "سننشئ نظام الحسابات في المرحلة القادمة."
      : "Account registration will be built in the next stage."
  );
});

// بدء البيع
document.getElementById("sellerBtn").addEventListener("click", () => {
  alert(
    currentLanguage === "ar"
      ? "سننشئ لوحة البائع في المرحلة القادمة."
      : "The seller dashboard is coming in the next stage."
  );
});

// السلة المؤقتة
document.getElementById("cartBtn").addEventListener("click", () => {
  if (cart.length === 0) {
    alert(currentLanguage === "ar" ? "السلة فارغة!" : "Your cart is empty!");
    return;
  }

  const total = cart.reduce(
    (sum, product) => sum + Number(product.price || 0), 0
  );

  const items = cart.map(product =>
    `${product.name} - ${product.price}`
  ).join("\n");

  alert(
    items + "\n\n" +
    (currentLanguage === "ar" ? "الإجمالي: " : "Total: ") +
    total + (currentLanguage === "ar" ? " جنيه" : " EGP") +
    "\n\n" +
    (currentLanguage === "ar"
      ? "السلة تجريبية حالياً."
      : "The cart is currently a demo.")
  );
});

// بدء التشغيل
updateCart();
loadProducts();

/* MADELY SUPABASE CONNECTION */

(function () {
  const SUPABASE_URL = "https://xewtvkwiugpprvbodbjn.supabase.co";

  // اترك مفتاحك الحالي هنا كما هو
  const SUPABASE_KEY ="sb_publishable_P0fN73qFaduelQR1bl7bpQ_z6KFfGh5";
 
  const script = document.createElement("script");

  script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";

  script.onload = function () {
    window.supabaseClient = window.supabase.createClient(
      SUPABASE_URL,
      SUPABASE_KEY
    );

    console.log("Madely connected to Supabase!");

    if (typeof loadProducts === "function") {
      loadProducts();
    }
  };

  script.onerror = function () {
    console.error("Could not load Supabase library.");
  };

  document.head.appendChild(script);
})();

