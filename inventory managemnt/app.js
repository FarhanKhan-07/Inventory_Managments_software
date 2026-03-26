const firebaseConfig = {
    apiKey: "AIzaSyCYmO1gsgN8cPjEpxaSiywnFybNrCUZN4M",
    authDomain: "zeeshankhanmobileinverntory.firebaseapp.com",
    projectId: "zeeshankhanmobileinverntory",
    storageBucket: "zeeshankhanmobileinverntory.firebasestorage.app",
    messagingSenderId: "965644597924",
    appId: "1:965644597924:web:c51c3a4d8cae5c0eb78431"
};

const ShopConfig = {
    name: "Zeeshan Khan and Brother Mobile and Laptop Center",
    phone: "+923444007242",
    address: "Totalai Near Hospital"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();
const auth = firebase.auth();

db.enablePersistence().catch(err => console.error("Persistence error", err));

// ==========================================
// UTILITIES & TOAST SYSTEM
// ==========================================
const Utils = {
    debouncer(func, wait) {
        let timeout;
        return function (...args) {
            const context = this;
            clearTimeout(timeout);
            timeout = setTimeout(() => func.apply(context, args), wait);
        };
    },

    showToast(message, type = 'info') {
        const container = document.getElementById('toast-container');
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;

        let icon = 'ℹ️';
        if (type === 'success') icon = '✅';
        if (type === 'error') icon = '⚠️';

        toast.innerHTML = `<span class="text-lg">${icon}</span><span>${message}</span>`;

        container.appendChild(toast);

        // Remove after 3 seconds
        setTimeout(() => {
            toast.classList.add('hiding');
            toast.addEventListener('animationend', () => toast.remove());
        }, 3000);
    },

    formatCurrency(amount) {
        return 'Rs. ' + parseFloat(amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    },

    // Sanitize a value for safe CSV output (escape quotes, wrap in quotes)
    csvSafe(val) {
        const str = String(val == null ? '' : val);
        // Escape any double-quotes by doubling them, then wrap in quotes
        return '"' + str.replace(/"/g, '""') + '"';
    },

    exportToCSV(data, filename) {
        if (!data || data.length === 0) return this.showToast("No data to export", "error");

        const csvContent = data.map(row => row.join(",")).join("\n");
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.setAttribute("href", url);
        link.setAttribute("download", filename);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        this.showToast("Export downloaded!", "success");
    },

    sendWhatsApp(phone, message) {
        // Clean phone number (remove +, spaces, etc if provided)
        const cleanPhone = phone ? phone.replace(/\D/g, '') : '';
        const encodedMsg = encodeURIComponent(message);

        // If phone exists, send to that number; otherwise open contact picker
        const url = cleanPhone
            ? `https://wa.me/${cleanPhone}?text=${encodedMsg}`
            : `https://wa.me/?text=${encodedMsg}`;

        window.open(url, '_blank');
    },

    // NUCLEAR PRINT OPTION: Uses a hidden iframe for 100% isolated printing
    printElement(elementId, title = 'Print', extraStyles = '') {
        const el = document.getElementById(elementId);
        if (!el) return;

        let iframe = document.getElementById('print-iframe');
        if (!iframe) {
            iframe = document.createElement('iframe');
            iframe.id = 'print-iframe';
            iframe.style.cssText = 'position:fixed;visibility:hidden;top:0;left:0;width:1px;height:1px;';
            document.body.appendChild(iframe);
        }

        const doc = iframe.contentWindow.document;
        doc.open();
        doc.write(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>${title}</title>
                <link rel="stylesheet" href="tailwind.min.css">
                <link rel="stylesheet" href="style.css">
                <style>
                    body { background: white !important; margin: 0; padding: 15px; font-family: 'Inter', sans-serif; height: auto !important; width: 100% !important; }
                    .no-print { display: none !important; }
                    #${elementId} { display: block !important; visibility: visible !important; position: static !important; width: 100% !important; overflow: visible !important; transform: none !important; }
                    /* Kill all scroll hiders */
                    * { overflow: visible !important; max-height: none !important; }
                    ${extraStyles}
                </style>
            </head>
            <body>
                <div id="${elementId}">${el.innerHTML}</div>
            </body>
            </html>
        `);
        doc.close();

        setTimeout(() => {
            iframe.contentWindow.focus();
            iframe.contentWindow.print();
        }, 700);
    }
};

// ==========================================
// APP STATE & MANAGERS
// ==========================================

const App = {
    state: {
        inventory: [],
        sales: [],
        used_devices: [],
        repairs: [],
        cart: [],
        user: null,
        showPosCost: false // Default to hidden
    },
    listeners: {
        inventory: null,
        sales: null,
        used_devices: null,
        repairs: null
    },

    init() {
        console.log("App Initializing - Version 4.0");
        AuthManager.init();
        UIManager.init();

        // Register Service Worker for PWA / offline caching
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.register('./sw.js')
                .then(reg => console.log('SW registered:', reg.scope))
                .catch(err => console.warn('SW registration failed:', err));
        }

        // Global Error Handler
        window.addEventListener('unhandledrejection', event => {
            Utils.showToast(event.reason.message || "An unexpected error occurred", 'error');
        });
    }
};

const AuthManager = {
    init() {
        // Set persistence to LOCAL (keeps user logged in after refresh/closing browser)
        auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL)
            .catch(err => console.error("Persistence error:", err));

        auth.onAuthStateChanged(user => {
            App.state.user = user;
            if (user) {
                UIManager.showApp();
                DataManager.startListeners();
                Utils.showToast(`Welcome back, ${user.email}`, 'success');
            } else {
                UIManager.showAuth();
                DataManager.stopListeners();
            }
        });
    },

    login(email, pass) {
        if (!email || !pass) return Utils.showToast("Please enter email and password", 'error');

        // Show loading state
        const btn = document.querySelector('#auth-screen button');
        const originalText = btn.innerText;
        btn.innerText = "AUTHENTICATING...";
        btn.disabled = true;

        auth.signInWithEmailAndPassword(email, pass)
            .catch(e => {
                Utils.showToast(e.message, 'error');
                btn.innerText = originalText;
                btn.disabled = false;
            });
    },

    register(email, pass) {
        if (!email || !pass) return Utils.showToast("Enter email and password", 'error');
        auth.createUserWithEmailAndPassword(email, pass)
            .then(() => Utils.showToast("Account Created!", 'success'))
            .catch(e => Utils.showToast(e.message, 'error'));
    },

    logout() {
        if (confirm("Are you sure you want to logout?")) {
            auth.signOut().then(() => {
                window.location.reload(); // Refresh to clean everything perfectly
            });
        }
    }
};

const DataManager = {
    startListeners() {
        if (App.listeners.inventory) return; // Already listening

        App.listeners.inventory = db.collection("inventory").onSnapshot(snap => {
            App.state.inventory = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            InventoryManager.render();
            // Also update POS search if open
            if (document.getElementById('pos').classList.contains('active')) POSManager.search();
        }, error => Utils.showToast("Error fetching inventory: " + error.message, 'error'));

        App.listeners.sales = db.collection("sales").onSnapshot(snap => {
            App.state.sales = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            if (document.getElementById('dashboard').classList.contains('active')) DashboardManager.updateStats();
        }, error => Utils.showToast("Error fetching sales: " + error.message, 'error'));

        App.listeners.used_devices = db.collection("used_devices").onSnapshot(snap => {
            App.state.used_devices = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            if (document.getElementById('used-entries').classList.contains('active')) UsedDeviceManager.render();
        }, error => Utils.showToast("Error fetching used devices: " + error.message, 'error'));

        App.listeners.repairs = db.collection("repairs").onSnapshot(snap => {
            App.state.repairs = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            if (document.getElementById('repair-section').classList.contains('active')) RepairManager.render();
        }, error => Utils.showToast("Error fetching repairs: " + error.message, 'error'));

        App.listeners.expenses = db.collection("expenses").onSnapshot(snap => {
            App.state.expenses = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            if (document.getElementById('expenses-tab').classList.contains('active')) ExpenseManager.render();
            DashboardManager.updateStats();
        }, error => Utils.showToast("Error fetching expenses: " + error.message, 'error'));
    },

    stopListeners() {
        if (App.listeners.inventory) App.listeners.inventory();
        if (App.listeners.sales) App.listeners.sales();
        if (App.listeners.used_devices) App.listeners.used_devices();
        if (App.listeners.repairs) App.listeners.repairs();
        if (App.listeners.expenses) App.listeners.expenses();
        App.listeners = { inventory: null, sales: null, used_devices: null, repairs: null, expenses: null };
        App.state = { inventory: [], sales: [], used_devices: [], repairs: [], expenses: [], cart: [], user: null };
    }
};

const InventoryManager = {
    editItemId: null,

    render() {
        const q = document.getElementById('inv-search').value.toLowerCase();
        const cat = document.getElementById('inv-filter-category').value;
        const list = document.getElementById('inventory-list');

        const filtered = App.state.inventory.filter(i => {
            const matchesSearch = i.name.toLowerCase().includes(q) || i.barcode.includes(q);
            const matchesCat = cat === "" || i.category === cat;
            return matchesSearch && matchesCat;
        });

        // Update Filter Options dynamically
        this.updateFilterOptions();

        list.innerHTML = filtered.map(item => {
            const isLowStock = item.stock < 5;
            const isCritical = item.stock <= 0;
            const rowClass = isLowStock ? 'bg-rose-50/30 dark:bg-rose-900/10' : '';
            const stockBadgeClass = isCritical ? 'badge-critical' : isLowStock ? 'bg-rose-100 text-rose-600 dark:bg-rose-900/50 dark:text-rose-400 animate-pulse' : 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400';

            return `
                <tr class="hover:bg-slate-50 dark:hover:bg-slate-700/50 transition border-b border-slate-100 dark:border-slate-700 last:border-0 ${rowClass}">
                    <td class="p-4" data-label="Product Details">
                        <div class="font-black text-slate-800 dark:text-white">${item.name}</div>
                        <div class="flex gap-2 items-center mt-1">
                            <span class="text-[10px] bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-600 font-bold uppercase">${item.category || 'Uncategorized'}</span>
                            <span class="text-[10px] text-slate-400 font-mono">${item.barcode}</span>
                        </div>
                    </td>
                    <td class="p-4 font-black text-indigo-600 dark:text-indigo-400 text-sm" data-label="Price">
                        ${Utils.formatCurrency(item.price)}
                    </td>
                    <td class="p-3 text-center">
                        <span class="px-3 py-1 rounded-full text-[10px] font-black uppercase ${stockBadgeClass}">
                            ${isCritical ? 'CRITICAL: 0' : item.stock}
                        </span>
                    </td>
                    <td class="p-4 text-right" data-label="Action">
                        <button onclick="InventoryManager.editItem('${item.id}')" class="text-slate-400 hover:text-indigo-600 transition p-2" title="Edit Product">✏️</button>
                        <button onclick="InventoryManager.printLabel('${item.id}')" class="text-slate-400 hover:text-indigo-600 transition p-2" title="Print Label">🖨️</button>
                        <button onclick="InventoryManager.deleteItem('${item.id}')" class="text-slate-300 hover:text-rose-500 transition p-2" title="Delete">🗑️</button>
                    </td>
                </tr>
            `;
        }).join('');
    },

    updateFilterOptions() {
        const select = document.getElementById('inv-filter-category');
        const currentVal = select.value;
        // Extract unique categories
        const categories = [...new Set(App.state.inventory.map(i => i.category).filter(c => c))].sort();

        // Save current options to avoid resetting selection while typing search
        if (select.options.length - 1 === categories.length && select.options[1]?.value === categories[0]) return;

        select.innerHTML = '<option value="">All Categories</option>' +
            categories.map(c => `<option value="${c}">${c}</option>`).join('');

        select.value = currentVal;
    },

    async saveProduct() {
        const name = document.getElementById('p-name').value.trim();
        const barcode = document.getElementById('p-barcode').value.trim();
        const category = document.getElementById('p-category').value.trim() || "Uncategorized";
        const cost = parseFloat(document.getElementById('p-cost').value) || 0;
        const price = parseFloat(document.getElementById('p-price').value);
        const stock = parseInt(document.getElementById('p-stock').value) || 0;

        // Validation
        if (!name) return Utils.showToast("Product name is required", 'error');
        if (isNaN(price) || price < 0) return Utils.showToast("Price must be a valid positive number", 'error');
        if (cost < 0) return Utils.showToast("Cost cannot be negative", 'error');
        if (stock < 0) return Utils.showToast("Stock cannot be negative", 'error');

        const btn = document.querySelector('#product-modal button[onclick*="saveProduct"]');
        const originalText = btn.innerText;
        btn.innerText = "SAVING...";
        btn.disabled = true;

        try {
            if (this.editItemId) {
                // Explicit Edit Mode
                await db.collection("inventory").doc(this.editItemId).update({
                    name, barcode, category, cost, price, stock
                });
                Utils.showToast("Product Updated!", 'success');
            } else {
                // Check if product exists (by barcode or name) for stock replenishment
                const existingItem = App.state.inventory.find(i =>
                    (barcode && i.barcode === barcode) || (i.name.toLowerCase() === name.toLowerCase())
                );

                if (existingItem) {
                    // Update existing item stock
                    const newStock = parseInt(existingItem.stock) + stock;
                    await db.collection("inventory").doc(existingItem.id).update({
                        stock: newStock,
                        price: price,
                        cost: cost,
                        category: category,
                        barcode: barcode || existingItem.barcode
                    });
                    Utils.showToast(`Stock updated! New total: ${newStock}`, 'success');
                } else {
                    // Create new item
                    await db.collection("inventory").add({ name, barcode, category, cost, price, stock });
                    Utils.showToast("New Product Saved!", 'success');
                }
            }

            UIManager.closeModal('product-modal');
            document.querySelectorAll('#product-modal input').forEach(i => i.value = '');
        } catch (e) {
            Utils.showToast(e.message, 'error');
        } finally {
            btn.innerText = originalText;
            btn.disabled = false;
        }
    },

    async deleteItem(id) {
        if (confirm("Delete product?")) {
            try {
                await db.collection("inventory").doc(id).delete();
                Utils.showToast("Product Deleted", 'success');
            } catch (e) {
                Utils.showToast(e.message, 'error');
            }
        }
    },

    editItem(id) {
        const item = App.state.inventory.find(i => i.id === id);
        if (!item) return;

        this.editItemId = id;
        document.getElementById('p-name').value = item.name;
        document.getElementById('p-barcode').value = item.barcode;
        document.getElementById('p-category').value = item.category || '';
        document.getElementById('p-cost').value = item.cost || 0;
        document.getElementById('p-price').value = item.price;
        document.getElementById('p-stock').value = item.stock;

        document.getElementById('product-modal-title').innerText = "Edit Product";
        document.getElementById('product-modal-submit').innerText = "UPDATE PRODUCT";

        UIManager.openModal('product-modal');
    },

    printLabel(id) {
        const item = App.state.inventory.find(i => i.id === id);
        if (!item) return;

        document.getElementById('l-name').innerText = item.name;
        document.getElementById('l-price').innerText = Utils.formatCurrency(item.price);

        try {
            JsBarcode("#l-barcode", item.barcode, {
                format: "CODE128",
                lineColor: "#000",
                width: 2,
                height: 50,
                displayValue: true
            });

            // Isolate and print
            Utils.printElement('label-print-container', 'Label Print');
        } catch (e) {
            Utils.showToast("Barcode Error: " + e.message, 'error');
        }
    },

    exportInventory() {
        const S = Utils.csvSafe;
        const header = ["Category", "Name", "Barcode", "Cost", "Price", "Stock", "Value (Cost)"];
        const rows = App.state.inventory.map(i => [
            S(i.category || ''),
            S(i.name),
            S(i.barcode),
            (i.cost || 0).toFixed(2),
            i.price.toFixed(2),
            i.stock,
            ((i.cost || 0) * i.stock).toFixed(2)
        ]);

        Utils.exportToCSV([header, ...rows], `inventory_export_${new Date().toISOString().split('T')[0]}.csv`);
    }
};

const POSManager = {
    search: Utils.debouncer(() => {
        const q = document.getElementById('pos-search').value.toLowerCase();

        // 1. Search New Inventory
        const inventoryResults = App.state.inventory.filter(i => i.name.toLowerCase().includes(q) || i.barcode.includes(q))
            .map(i => ({ ...i, type: 'new' }));

        // 2. Search Used Devices (In Stock Only)
        const usedResults = App.state.used_devices.filter(i =>
            (i.model.toLowerCase().includes(q) || i.imei.includes(q)) && i.status === 'In Stock'
        ).map(i => ({
            id: i.id,
            name: `${i.model} (${i.condition})`,
            price: i.price,
            cost: i.cost,
            stock: 1, // Logic handled differently, but keeping prompt for UI compat
            type: 'used',
            imei: i.imei
        }));

        const results = [...inventoryResults, ...usedResults];
        const grid = document.getElementById('search-results');

        if (results.length === 0) {
            grid.innerHTML = `<div class="col-span-full text-center text-slate-400 py-4">No products found</div>`;
            return;
        }

        grid.innerHTML = results.slice(0, 50).map(i => `
            <div onclick="POSManager.addToCart('${i.id}', '${i.type}')" 
                class="bg-white dark:bg-slate-800 p-4 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 cursor-pointer hover:border-indigo-500 transition active:scale-95 group relative mb-2">
                
                <div class="flex justify-between items-start mb-2">
                    ${i.type === 'used' ? '<span class="bg-amber-100 text-amber-700 text-[9px] font-black px-2 py-0.5 rounded leading-none">USED</span>' :
                `<span class="bg-slate-100 dark:bg-slate-700 text-slate-400 text-[9px] font-black px-2 py-0.5 rounded leading-none uppercase">${i.category || 'General'}</span>`}
                    
                    ${i.stock < 5 && i.type === 'new' ? '<span class="w-2 h-2 rounded-full bg-rose-500 animate-pulse"></span>' : ''}
                </div>
                
                <p class="font-bold text-xs truncate dark:text-white">${i.name}</p>
                <div class="flex justify-between items-end mt-2">
                    <p class="text-indigo-600 dark:text-indigo-400 font-black text-sm">${Utils.formatCurrency(i.price)}</p>
                    <p class="text-[9px] text-slate-400 font-bold">${i.type === 'used' ? `IMEI: ${i.imei.slice(-4)}` : `${i.stock} In Stock`}</p>
                </div>
            </div>
        `).join('');
    }, 300),

    addToCart(id, type = 'new') {
        let item;

        if (type === 'used') {
            const rawItem = App.state.used_devices.find(i => i.id === id);
            if (!rawItem || rawItem.status !== 'In Stock') return Utils.showToast("Device unavailable", 'error');

            // Transform to cart format
            item = {
                id: rawItem.id,
                name: `${rawItem.model} (${rawItem.condition})`,
                price: rawItem.price,
                cost: rawItem.cost,
                stock: 1,
                type: 'used'
            };
        } else {
            const rawItem = App.state.inventory.find(i => i.id === id);
            item = { ...rawItem, type: 'new' };
        }

        if (item.stock <= 0) return Utils.showToast("Out of stock!", 'error');

        const inCart = App.state.cart.find(c => c.id === id);

        if (inCart) {
            if (type === 'used') return Utils.showToast("Unique item already in cart", 'info');
            inCart.qty++;
        } else {
            App.state.cart.push({ ...item, qty: 1 });
        }

        // Visual Feedback
        Utils.showToast(`Added ${item.name}`, 'info');

        const cartContainer = document.querySelector('.lg\\:col-span-4 > div');
        if (cartContainer) {
            cartContainer.classList.remove('animate-wiggle');
            void cartContainer.offsetWidth; // Trigger reflow
            cartContainer.classList.add('animate-wiggle');
        }

        this.renderCart();
    },

    renderCart() {
        let total = 0;
        document.getElementById('cart-items').innerHTML = App.state.cart.map((item, idx) => {
            total += item.price * item.qty;
            return `<div class="flex justify-between items-start bg-slate-50 dark:bg-slate-700 p-3 rounded-lg border dark:border-slate-600 text-xs animate-[fadeIn_0.2s] dark:text-white mb-2">
                <div class="flex-1">
                    <p class="font-bold mb-1">${item.name}</p>
                    <div class="flex items-center gap-2">
                         <div class="flex flex-col">
                            <label class="text-[10px] text-slate-400">Price</label>
                            <input type="number" value="${item.price}" 
                                onchange="POSManager.updateCartPrice(${idx}, this.value)"
                                class="w-24 px-2 py-1 rounded border border-slate-200 dark:border-slate-600 dark:bg-slate-800 text-emerald-600 font-bold outline-none focus:ring-1 focus:ring-emerald-500">
                         </div>
                         <div class="flex flex-col">
                            <label class="text-[10px] text-slate-400">Qty</label>
                             <div class="px-2 py-1 bg-white dark:bg-slate-800 border dark:border-slate-600 rounded text-slate-500 font-bold text-center">${item.qty}</div>
                         </div>
                    </div>
                    ${App.state.showPosCost && item.cost ? `<p class="text-[10px] text-rose-400 mt-1 font-mono">CP: ${Utils.formatCurrency(item.cost)}</p>` : ''}
                </div>
                <button onclick="POSManager.removeFromCart(${idx})" class="text-slate-400 px-2 hover:text-rose-500 transition text-lg leading-none">&times;</button>
            </div>`;
        }).join('');
        document.getElementById('cart-total').innerText = Utils.formatCurrency(total);

        // Sync checkbox state if re-rendered
        const checkbox = document.getElementById('show-cost-toggle');
        if (checkbox) checkbox.checked = App.state.showPosCost;
    },

    toggleCostDisplay(show) {
        App.state.showPosCost = show;
        this.renderCart();
    },

    updateCartPrice(idx, newPrice) {
        const price = parseFloat(newPrice);
        if (isNaN(price) || price < 0) {
            Utils.showToast("Price cannot be negative", 'error');
            return this.renderCart(); // Revert if invalid
        }
        App.state.cart[idx].price = price;
        this.renderCart(); // Recalculate totals
    },

    removeFromCart(idx) {
        App.state.cart.splice(idx, 1);
        this.renderCart();
    },

    async checkout() {
        if (App.state.cart.length === 0) return Utils.showToast("Cart is empty!", 'error');

        const finalCartItems = JSON.parse(JSON.stringify(App.state.cart));
        let totalRevenue = 0;
        let totalCost = 0;

        finalCartItems.forEach(item => {
            totalRevenue += (item.price * item.qty);
            const itemCost = item.cost || 0;
            totalCost += (itemCost * item.qty);
        });

        const totalProfit = totalRevenue - totalCost;
        const btn = document.querySelector('button[onclick="POSManager.checkout()"]'); // We need to update HTML onclick

        try {
            const batch = db.batch();

            finalCartItems.forEach(item => {
                if (item.type === 'used') {
                    // Mark used device as Sold
                    const ref = db.collection("used_devices").doc(item.id);
                    batch.update(ref, { status: 'Sold' });
                } else {
                    // Decrement New Inventory Stock
                    const ref = db.collection("inventory").doc(item.id);
                    batch.update(ref, { stock: firebase.firestore.FieldValue.increment(-item.qty) });
                }
            });

            const saleRef = db.collection("sales").doc();
            batch.set(saleRef, {
                date: new Date().toISOString(),
                total: totalRevenue,
                profit: totalProfit,
                items: finalCartItems
            });

            await batch.commit();

            App.state.cart = [];
            this.renderCart();
            this.showReceipt(finalCartItems, totalRevenue);
            Utils.showToast("Sale Completed!", 'success');
        } catch (e) {
            Utils.showToast("Checkout Failed: " + e.message, 'error');
        }
    },

    showReceipt(items, totalAmount) {
        const list = document.getElementById('r-items');
        list.innerHTML = items.map(item => `
            <div class="flex justify-between items-center border-b border-dashed border-slate-300 py-2">
                <div class="text-left">
                    <div class="font-bold text-slate-800 text-xs uppercase">${item.name}</div>
                    <div class="text-[10px] text-slate-500">${item.qty} x ${Utils.formatCurrency(item.price)}</div>
                </div>
                <div class="font-bold text-slate-900 text-sm">
                    ${Utils.formatCurrency(item.price * item.qty)}
                </div>
            </div>
        `).join('');
        if (document.getElementById('r-total')) document.getElementById('r-total').innerText = Utils.formatCurrency(totalAmount);
        if (document.getElementById('r-date')) document.getElementById('r-date').innerText = new Date().toLocaleString();

        // Reset phone input for new receipt
        if (document.getElementById('r-phone')) document.getElementById('r-phone').value = '';

        // Clean any stale print classes, then set receipt mode
        ['printing-receipt', 'printing-repair', 'printing-report', 'printing-label'].forEach(c => document.body.classList.remove(c));
        document.body.classList.add('printing-receipt');
        UIManager.openModal('receipt-modal');
    },

    sendWhatsAppReceipt() {
        const total = document.getElementById('r-total').innerText;
        const phone = document.getElementById('r-phone').value;
        const items = Array.from(document.querySelectorAll('#r-items > div')).map(el => {
            const name = el.querySelector('.font-bold').innerText;
            const details = el.querySelector('.text-\\[10px\\]').innerText;
            const subtotal = el.querySelector('.font-bold.text-slate-900').innerText;
            return `• *${name}*\n  ${details} = ${subtotal}`;
        }).join('\n');

        let message = `*${ShopConfig.name}*\n`;
        message += `_Receipt Date: ${new Date().toLocaleString()}_\n\n`;
        message += `*ITEMS:*\n${items}\n\n`;
        message += `*TOTAL: ${total}*\n\n`;
        message += `Thank you for your business!\n`;
        message += `📍 ${ShopConfig.address}\n`;
        message += `📞 Shop: ${ShopConfig.phone}`;

        Utils.sendWhatsApp(phone, message);
        Utils.showToast("WhatsApp opened!", "success");
    }
};

const DashboardManager = {
    updateStats() {
        const sales = App.state.sales.filter(s => s.status !== 'Returned');
        const repairs = App.state.repairs.filter(r => r.status === 'Delivered');

        const salesRevenue = sales.reduce((sum, s) => sum + (s.total || 0), 0);
        const repairIncome = repairs.reduce((sum, r) => sum + (r.finalCost || r.cost || 0), 0);
        const totalExpenses = App.state.expenses ? App.state.expenses.reduce((sum, e) => sum + (e.amount || 0), 0) : 0;

        const totalRevenue = salesRevenue + repairIncome;

        const totalItems = sales.reduce((sum, s) => sum + (s.items || []).reduce((is, i) => is + (i.qty || 0), 0), 0);

        const salesProfit = sales.reduce((sum, s) => sum + (s.profit || 0), 0);
        const netProfit = (salesProfit + repairIncome) - totalExpenses;

        const lowStockCount = App.state.inventory.filter(i => i.stock < 5).length;

        document.getElementById('stat-revenue').innerText = Utils.formatCurrency(totalRevenue);
        if (document.getElementById('stat-repair-income')) document.getElementById('stat-repair-income').innerText = Utils.formatCurrency(repairIncome);
        if (document.getElementById('stat-expenses')) document.getElementById('stat-expenses').innerText = Utils.formatCurrency(totalExpenses);
        document.getElementById('stat-items').innerText = totalItems;
        document.getElementById('stat-profit').innerText = Utils.formatCurrency(netProfit);
        document.getElementById('stat-low-stock').innerText = lowStockCount;

        this.renderLowStock();
        try { this.renderChart(); } catch (e) { console.error("Chart error", e); }
        try { this.renderTopProducts(); } catch (e) { console.error("Top Products error", e); }
        try { this.renderActivityFeed(); } catch (e) { console.error("Activity Feed error", e); }
        try { this.generateReport(false); } catch (e) { console.error("Report Generation error", e); }
    },

    renderTopProducts() {
        try {
            const list = document.getElementById('top-selling-list');
            if (!list) return;

            const productSales = {};
            // Defensive coding: Check if sales exists and is array
            (App.state.sales || []).filter(s => s.status !== 'Returned').forEach(sale => {
                // Defensive coding: Check if items exists and is array
                (sale.items || []).forEach(item => {
                    const name = item.name || 'Unknown Item';
                    productSales[name] = (productSales[name] || 0) + (item.qty || 0);
                });
            });

            const topItems = Object.entries(productSales)
                .sort(([, a], [, b]) => b - a)
                .slice(0, 5);

            if (topItems.length === 0) {
                list.innerHTML = `<div class="text-center py-8 text-slate-400 text-xs">No sales data yet</div>`;
                return;
            }

            list.innerHTML = topItems.map(([name, qty], index) => `
                <div class="flex items-center justify-between group">
                    <div class="flex items-center gap-3">
                        <span class="w-6 h-6 flex items-center justify-center rounded-full bg-slate-100 dark:bg-slate-700 text-[10px] font-black ${index === 0 ? 'bg-amber-100 text-amber-600' : 'text-slate-400'}">${index + 1}</span>
                        <span class="text-xs font-bold text-slate-700 dark:text-slate-300 truncate max-w-[120px]">${name}</span>
                    </div>
                    <span class="text-[10px] font-black text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">${qty} Sold</span>
                </div>
            `).join('');
        } catch (e) {
            console.error("renderTopProducts Error:", e);
            const list = document.getElementById('top-selling-list');
            if (list) list.innerHTML = `<div class="text-rose-500 text-xs p-2">Error loading top products</div>`;
        }
    },

    renderActivityFeed() {
        try {
            const feed = document.getElementById('activity-feed');
            if (!feed) return;

            // Combine Sales and Repairs for activity
            const activities = [
                ...(App.state.sales || []).map(s => ({ type: 'sale', date: s.date, data: s })),
                ...(App.state.repairs || []).map(r => ({ type: 'repair', date: r.updatedAt || r.receivedDate, data: r }))
            ].sort((a, b) => {
                const dateA = new Date(a.date).getTime() || 0;
                const dateB = new Date(b.date).getTime() || 0;
                return dateB - dateA;
            }).slice(0, 4);

            if (activities.length === 0) {
                feed.innerHTML = `<div class="col-span-4 text-center py-4 text-slate-400 text-xs">No recent activity</div>`;
                return;
            }

            feed.innerHTML = activities.map(act => {
                const time = new Date(act.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                if (act.type === 'sale') {
                    // Defensive join
                    const itemsText = (act.data.items || []).map(i => i.name).join(', ') || 'Unknown Items';
                    const isReturned = act.data.status === 'Returned';
                    return `
                    <div class="p-3 bg-slate-50 dark:bg-slate-700/50 rounded-xl border border-slate-100 dark:border-slate-600 flex flex-col gap-1 ${isReturned ? 'opacity-60 grayscale' : ''}">
                        <div class="flex justify-between items-start">
                            <span class="text-[9px] font-black ${isReturned ? 'text-rose-600 bg-rose-50' : 'text-emerald-600 bg-emerald-50'} px-1.5 py-0.5 rounded">${isReturned ? 'RETURNED' : 'NEW SALE'}</span>
                            <span class="text-[9px] text-slate-400 font-bold">${time}</span>
                        </div>
                        <div class="text-[11px] font-bold text-slate-700 dark:text-slate-300 truncate">${itemsText}</div>
                        <div class="text-[10px] font-black ${isReturned ? 'text-rose-500 line-through' : 'text-indigo-600'}">${Utils.formatCurrency(act.data.total || 0)}</div>
                    </div>`;
                } else {
                    const repairStatus = act.data.status || 'Unknown';
                    let statusBadgeClass = '';
                    let statusText = repairStatus.toUpperCase();
                    if (repairStatus === 'Pending') {
                        statusBadgeClass = 'bg-amber-50 text-amber-600';
                    } else if (repairStatus === 'Fixed') {
                        statusBadgeClass = 'bg-emerald-50 text-emerald-600';
                    } else if (repairStatus === 'Delivered') {
                        statusBadgeClass = 'bg-indigo-50 text-indigo-600';
                    } else if (repairStatus === 'Cancelled') {
                        statusBadgeClass = 'bg-rose-50 text-rose-600';
                    } else {
                        statusBadgeClass = 'bg-slate-50 text-slate-600';
                    }

                    return `
                        <div class="p-3 bg-slate-50 dark:bg-slate-700/50 rounded-xl border border-slate-100 dark:border-slate-600 flex flex-col gap-1">
                            <div class="flex justify-between items-start">
                                <span class="text-[9px] font-black px-1.5 py-0.5 rounded ${statusBadgeClass}">REPAIR: ${statusText}</span>
                                <span class="text-[9px] text-slate-400 font-bold">${time}</span>
                            </div>
                            <div class="text-[11px] font-bold text-slate-700 dark:text-slate-300 truncate">${act.data.customerName || 'Cust'} - ${act.data.model || 'Device'}</div>
                            <div class="text-[10px] text-slate-400 uppercase font-black">${(act.data.problem || '').slice(0, 20)}...</div>
                        </div>`;
                }
            }).join('');
        } catch (e) {
            console.error("renderActivityFeed Error:", e);
            const feed = document.getElementById('activity-feed');
            if (feed) feed.innerHTML = `<div class="col-span-4 text-rose-500 text-xs p-2 text-center">Error loading activity feed</div>`;
        }
    },

    renderLowStock() {
        const list = document.getElementById('low-stock-list');
        const lowStockItems = App.state.inventory
            .filter(i => i.stock < 5)
            .sort((a, b) => a.stock - b.stock)
            .slice(0, 20); // Limit to top 20 critical items

        if (lowStockItems.length === 0) {
            list.innerHTML = `<tr><td colspan="3" class="p-4 text-center text-emerald-500 font-bold">✅ High Stock Levels! All items > 5 units.</td></tr>`;
            return;
        }

        list.innerHTML = lowStockItems.map(i => `
            <tr>
                <td class="p-4 font-bold text-slate-700 dark:text-slate-200">${i.name}</td>
                <td class="p-4 text-center">
                    <span class="px-2 py-1 rounded text-xs font-bold ${i.stock === 0 ? 'bg-rose-600 text-white' : 'bg-rose-100 text-rose-600'}">
                        ${i.stock}
                    </span>
                </td>
                <td class="p-4 text-right text-xs font-bold text-rose-500 uppercase">
                    ${i.stock === 0 ? 'OUT OF STOCK' : 'ORDER SOON'}
                </td>
            </tr>
        `).join('');
    },

    renderChart() {
        try {
            const canvas = document.getElementById('revenueTrendChart');
            if (!canvas) return;

            // 1. Precise Chart Destruction
            if (window.myRevenueChart instanceof Chart) {
                window.myRevenueChart.destroy();
            }

            const ctx = canvas.getContext('2d');

            // 2. Data Preparation
            const dates = [];
            for (let i = 6; i >= 0; i--) {
                const d = new Date();
                d.setDate(d.getDate() - i);
                dates.push(d.toISOString().split('T')[0]);
            }

            const chartData = dates.map(dateStr => {
                const daySales = (App.state.sales || [])
                    .filter(s => s.date && s.date.startsWith(dateStr) && s.status !== 'Returned')
                    .reduce((sum, s) => sum + (s.total || 0), 0);

                const dayRepairs = (App.state.repairs || [])
                    .filter(r => {
                        const rDate = (r.updatedAt || r.receivedDate || '').split('T')[0];
                        return rDate === dateStr && r.status === 'Delivered';
                    })
                    .reduce((sum, r) => sum + (r.finalCost || r.cost || 0), 0);

                return daySales + dayRepairs;
            });

            // 3. New Chart Instance
            window.myRevenueChart = new Chart(ctx, {
                type: 'line',
                data: {
                    labels: dates.map(d => d.split('-').slice(1).join('/')),
                    datasets: [{
                        label: 'Total Revenue',
                        data: chartData,
                        borderColor: '#4f46e5',
                        backgroundColor: 'rgba(79, 70, 229, 0.1)',
                        borderWidth: 3,
                        tension: 0.3,
                        fill: true,
                        pointBackgroundColor: '#4f46e5',
                        pointRadius: 4,
                        pointHoverRadius: 6
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    layout: { padding: { top: 10, bottom: 10 } },
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            mode: 'index',
                            intersect: false,
                            backgroundColor: '#1e293b',
                            titleFont: { size: 13, weight: 'bold' },
                            bodyFont: { size: 12 },
                            padding: 12,
                            displayColors: false,
                            callbacks: {
                                label: (ctx) => ` Revenue: ${Utils.formatCurrency(ctx.parsed.y)}`
                            }
                        }
                    },
                    scales: {
                        y: {
                            beginAtZero: true,
                            grid: { color: 'rgba(226, 232, 240, 0.4)', drawBorder: false },
                            ticks: {
                                font: { size: 10, weight: '600' },
                                color: '#64748b',
                                maxTicksLimit: 5,
                                callback: (val) => Utils.formatCurrency(val).split('.')[0]
                            }
                        },
                        x: {
                            grid: { display: false },
                            ticks: {
                                font: { size: 10, weight: '600' },
                                color: '#64748b'
                            }
                        }
                    }
                }
            });
        } catch (error) {
            console.error("Dashboard Chart Error:", error);
        }
    },

    onPeriodChange() {
        const period = document.getElementById('report-period').value;
        if (period === 'custom') {
            document.getElementById('report-from').classList.remove('hidden');
            document.getElementById('report-to').classList.remove('hidden');
        } else {
            document.getElementById('report-from').classList.add('hidden');
            document.getElementById('report-to').classList.add('hidden');
        }
    },

    generateReport(showSummary = false) {
        try {
            const period = document.getElementById('report-period').value;
            let startDate = new Date();
            let endDate = new Date();

            startDate.setHours(0, 0, 0, 0);
            endDate.setHours(23, 59, 59, 999);

            if (period === '7days') {
                startDate.setDate(startDate.getDate() - 7);
            } else if (period === 'month') {
                startDate.setDate(1);
            } else if (period === 'year') {
                startDate.setMonth(0, 1);
            } else if (period === 'custom') {
                const f = document.getElementById('report-from').value;
                const t = document.getElementById('report-to').value;
                if (!f || !t) {
                    startDate.setDate(startDate.getDate() - 7);
                } else {
                    startDate = new Date(f); startDate.setHours(0, 0, 0, 0);
                    endDate = new Date(t); endDate.setHours(23, 59, 59, 999);
                }
            }

            console.log("Generating Report:", period, startDate, endDate);

            const filteredSalesTotalable = (App.state.sales || []).filter(s => {
                if (!s.date || s.status === 'Returned') return false;
                const d = new Date(s.date);
                return d >= startDate && d <= endDate;
            });

            const filteredSalesAll = (App.state.sales || []).filter(s => {
                if (!s.date) return false;
                const d = new Date(s.date);
                return d >= startDate && d <= endDate;
            });

            const filteredRepairs = (App.state.repairs || []).filter(r => {
                if (r.status !== 'Delivered') return false;
                const d = new Date(r.updatedAt || r.receivedDate || new Date());
                return d >= startDate && d <= endDate;
            });

            const filteredExpenses = (App.state.expenses || []).filter(e => {
                const d = new Date(e.date || e.id); // Expenses usually have date or ID as timestamp
                return d >= startDate && d <= endDate;
            });

            // Calculate totals
            const salesRevenue = filteredSalesTotalable.reduce((a, b) => a + (b.total || 0), 0);
            const salesCost = filteredSalesTotalable.reduce((a, b) => {
                const itemsCost = (b.items || []).reduce((sum, item) => sum + ((item.cost || 0) * (item.qty || 0)), 0);
                return a + itemsCost;
            }, 0);
            const repairRevenue = filteredRepairs.reduce((a, b) => a + (b.finalCost || b.cost || 0), 0);
            const expenseTotal = filteredExpenses.reduce((a, b) => a + (b.amount || 0), 0);

            const totalRevenue = salesRevenue + repairRevenue;
            const grossSalesProfit = salesRevenue - salesCost;
            const netProfit = (grossSalesProfit + repairRevenue) - expenseTotal;

            // Sort and Limit for display
            const displaySales = filteredSalesAll.slice(0, 50);
            const displayRepairs = filteredRepairs.slice(0, 50);

            // 1. Populate Transaction List (History View)
            const list = document.getElementById('sales-history-list');
            if (displaySales.length === 0 && displayRepairs.length === 0) {
                if (list) list.innerHTML = `<tr><td colspan="4" class="p-8 text-center text-slate-400">No transactions found.</td></tr>`;
            } else {
                let html = displaySales.map(sale => {
                    const itemsHtml = (sale.items || []).map(i =>
                        `<div class="text-[10px] text-slate-600"><span class="font-bold">• ${i.name || 'Item'}</span> <span class="text-slate-400">x${i.qty || 0}</span></div>`
                    ).join('');

                    return `
                    <tr class="border-b border-slate-50 hover:bg-slate-50 transition">
                        <td class="p-2 align-top">
                            <div class="font-bold text-slate-700 text-xs">${new Date(sale.date || new Date()).toLocaleDateString()}</div>
                            <div class="flex items-center gap-1">
                                <span class="text-[9px] text-slate-400 font-bold uppercase">${sale.status === 'Returned' ? 'RETURNED' : 'SALE'}</span>
                                ${sale.status === 'Returned' ? '<span class="w-1.5 h-1.5 rounded-full bg-rose-500"></span>' : ''}
                            </div>
                        </td>
                        <td class="p-2 align-top">${itemsHtml}</td>
                        <td class="p-2 align-top font-black text-indigo-600 text-xs">${Utils.formatCurrency(sale.total || 0)}</td>
                        <td class="p-2 text-right align-top flex flex-col gap-1 items-end">
                             <button onclick="DashboardManager.printSale('${sale.id}')" class="text-indigo-600 hover:bg-indigo-50 px-2 py-0.5 rounded text-[8px] font-bold border border-indigo-100 uppercase mb-1">PRINT</button>
                             ${sale.status !== 'Returned' ? `<button onclick="DashboardManager.returnSale('${sale.id}')" class="text-rose-600 hover:bg-rose-50 px-2 py-0.5 rounded text-[8px] font-bold border border-rose-100 uppercase">RETURN</button>` : `<span class="text-[8px] text-rose-500 font-black italic">VOIDED</span>`}
                        </td>
                    </tr>`;
                }).join('');

                // Add repairs to history
                html += displayRepairs.map(rep => `
                    <tr class="border-b border-slate-50 hover:bg-slate-50 transition bg-indigo-50/30">
                        <td class="p-2 align-top">
                            <div class="font-bold text-slate-700 text-xs">${new Date(rep.updatedAt || rep.receivedDate || new Date()).toLocaleDateString()}</div>
                            <div class="text-[9px] text-indigo-400 font-bold">REPAIR</div>
                        </td>
                        <td class="p-2 align-top">
                            <div class="text-[10px] font-bold text-slate-600 uppercase">${rep.model || 'Device'}</div>
                            <div class="text-[9px] text-slate-400 italic">${rep.problem || ''}</div>
                        </td>
                        <td class="p-2 align-top font-black text-indigo-600 text-xs">${Utils.formatCurrency(rep.finalCost || rep.cost || 0)}</td>
                        <td class="p-2 text-right align-top text-[8px] text-slate-300 uppercase">DONE</td>
                    </tr>
                `).join('');

                if (list) list.innerHTML = html;
            }

            // 2. Aggregate Data for Product Summary
            const summary = {};
            filteredSalesTotalable.forEach(sale => {
                (sale.items || []).forEach(item => {
                    const name = item.name || 'Unknown';
                    if (!summary[name]) summary[name] = { qty: 0, revenue: 0, price: item.price || 0 };
                    summary[name].qty += (item.qty || 0);
                    summary[name].revenue += ((item.qty || 0) * (item.price || 0));
                });
            });

            // 3. Render Product Summary Table
            const summaryList = document.getElementById('report-summary-list');
            let summaryHtml = Object.keys(summary).map(name => {
                const item = summary[name];
                return `<tr class="border-b border-slate-50 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/50">
                    <td class="p-3 font-bold text-slate-700 dark:text-slate-200 text-xs">${name}</td>
                    <td class="p-3 text-center text-xs">${item.qty}</td>
                    <td class="p-3 text-xs">${Utils.formatCurrency(item.price)}</td>
                    <td class="p-3 text-right font-black text-emerald-600 text-xs">${Utils.formatCurrency(item.revenue)}</td>
                 </tr>`;
            }).join('');
            if (summaryList) summaryList.innerHTML = summaryHtml || '<tr><td colspan="4" class="p-4 text-center text-slate-400">No products sold.</td></tr>';

            // 4. Render Repair Service Details Table
            const repairSummaryList = document.getElementById('report-repairs-list');
            if (repairSummaryList) {
                if (filteredRepairs.length === 0) {
                    repairSummaryList.innerHTML = '<tr><td colspan="2" class="p-4 text-center text-slate-400 text-xs">No repairs completed.</td></tr>';
                } else {
                    repairSummaryList.innerHTML = filteredRepairs.map(rep => `
                        <tr class="border-b border-slate-50 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/50">
                            <td class="p-2">
                                <div class="font-bold text-indigo-600 dark:text-indigo-400 text-[10px] uppercase">${rep.model || 'Device'}</div>
                                <div class="text-[9px] text-slate-400 italic">${(rep.problem || 'No fault detail').slice(0, 100)}</div>
                            </td>
                            <td class="p-2 text-right font-black text-indigo-600 text-[10px]">${Utils.formatCurrency(rep.cost || 0)}</td>
                        </tr>
                    `).join('');
                }
            }

            // 5. Render Expense List
            const expenseSummaryList = document.getElementById('report-expenses-list');
            if (expenseSummaryList) {
                if (filteredExpenses.length === 0) {
                    expenseSummaryList.innerHTML = '<tr><td colspan="2" class="p-4 text-center text-slate-400 text-xs">No expenses recorded.</td></tr>';
                } else {
                    expenseSummaryList.innerHTML = filteredExpenses.map(exp => `
                        <tr class="border-b border-slate-50 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/50">
                            <td class="p-2">
                                <div class="font-bold text-rose-600 dark:text-rose-400 text-[10px] uppercase">${exp.category || 'General'}</div>
                                <div class="text-[9px] text-slate-400 italic">${exp.note || 'No note'}</div>
                            </td>
                            <td class="p-2 text-right font-black text-rose-600 text-[10px]">${Utils.formatCurrency(exp.amount || 0)}</td>
                        </tr>
                    `).join('');
                }
            }

            // 6. Update Summary Totals
            if (document.getElementById('report-repair-total')) document.getElementById('report-repair-total').innerText = Utils.formatCurrency(repairRevenue);
            if (document.getElementById('report-expense-total')) document.getElementById('report-expense-total').innerText = Utils.formatCurrency(expenseTotal);
            if (document.getElementById('report-gross-profit')) document.getElementById('report-gross-profit').innerText = Utils.formatCurrency(grossSalesProfit);
            if (document.getElementById('report-repair-income-summary')) document.getElementById('report-repair-income-summary').innerText = Utils.formatCurrency(repairRevenue);
            if (document.getElementById('report-final-profit')) document.getElementById('report-final-profit').innerText = Utils.formatCurrency(netProfit);
            if (document.getElementById('report-total-revenue')) document.getElementById('report-total-revenue').innerText = Utils.formatCurrency(totalRevenue);

            // 7. Stats Cards Sync (Update dashboard cards to match period)
            document.getElementById('stat-revenue').innerText = Utils.formatCurrency(totalRevenue);
            if (document.getElementById('stat-repair-income')) document.getElementById('stat-repair-income').innerText = Utils.formatCurrency(repairRevenue);
            if (document.getElementById('stat-profit')) document.getElementById('stat-profit').innerText = Utils.formatCurrency(netProfit);

            // Toggle Views
            if (showSummary) {
                document.getElementById('report-summary-section').classList.remove('hidden');
                document.getElementById('recent-transactions-section').classList.add('hidden');
            } else {
                document.getElementById('report-summary-section').classList.add('hidden');
                document.getElementById('recent-transactions-section').classList.remove('hidden');
            }

        } catch (e) {
            console.error(e);
            Utils.showToast("Report Generation Error: " + e.message, 'error');
        }
    },

    closeReport() {
        document.getElementById('report-summary-section').classList.add('hidden');
        document.getElementById('recent-transactions-section').classList.remove('hidden');
    },

    printSale(saleId) {
        const sale = App.state.sales.find(s => s.id === saleId);
        if (!sale) return Utils.showToast("Sale record not found", 'error');

        // Reuse POSManager.showReceipt logic to populate and show the modal
        POSManager.showReceipt(sale.items, sale.total);

        // Populate correct date from the record (showReceipt uses current date)
        if (document.getElementById('r-date')) {
            document.getElementById('r-date').innerText = new Date(sale.date).toLocaleString();
        }

        // Trigger print after modal is rendered, clean up after
        setTimeout(() => {
            Utils.printElement('receipt-modal', 'Sales Receipt');
        }, 800);
    },

    async returnSale(saleId) {
        if (!confirm("RESTORE STOCK & MARK AS RETURNED?\n(History will be kept but record will be voided)")) return;
        const sale = App.state.sales.find(s => s.id === saleId);
        if (!sale) return;

        try {
            const batch = db.batch();

            for (const soldItem of sale.items) {
                if (soldItem.type === 'used') {
                    // 1. Used Device: Revert status to 'In Stock'
                    const ref = db.collection("used_devices").doc(soldItem.id);
                    // CHECK: Ensure device hasn't been deleted or re-sold
                    const snap = await ref.get();
                    if (snap.exists) {
                        batch.update(ref, { status: 'In Stock' });
                    }
                } else {
                    // 2. New Inventory: Increment Stock
                    const ref = db.collection("inventory").doc(soldItem.id);
                    const snap = await ref.get();
                    if (snap.exists) {
                        batch.update(ref, { stock: firebase.firestore.FieldValue.increment(soldItem.qty) });
                    }
                }
            }

            // Mark sale as Returned instead of deleting
            batch.update(db.collection("sales").doc(saleId), {
                status: 'Returned',
                returnedAt: new Date().toISOString(),
                total: 0,
                profit: 0
            });

            await batch.commit();
            Utils.showToast("Return Successful (Record Voided)", 'success');
        } catch (e) {
            Utils.showToast("Return Failed: " + e.message, 'error');
        }
    },

    exportReport() {
        // Reuse generation logic to get filtered sales
        // Note: Ideally, generateReport should return the filtered list, but we can re-filter here for simplicity
        const period = document.getElementById('report-period').value;
        let startDate = new Date();
        let endDate = new Date();

        startDate.setHours(0, 0, 0, 0);
        endDate.setHours(23, 59, 59, 999);

        if (period === '7days') startDate.setDate(startDate.getDate() - 7);
        else if (period === 'month') startDate.setDate(1);
        else if (period === 'year') startDate.setMonth(0, 1);
        else if (period === 'custom') {
            const f = document.getElementById('report-from').value;
            const t = document.getElementById('report-to').value;
            startDate = new Date(f); startDate.setHours(0, 0, 0, 0);
            endDate = new Date(t); endDate.setHours(23, 59, 59, 999);
        }

        const filteredSales = App.state.sales.filter(s => {
            const d = new Date(s.date);
            return d >= startDate && d <= endDate;
        }).sort((a, b) => new Date(b.date) - new Date(a.date));

        const header = ["Date", "Time", "Items", "Total ($)", "Profit ($)"];
        const rows = filteredSales.map(s => {
            const d = new Date(s.date);
            const itemsSummary = s.items.map(i => `${i.name} (x${i.qty})`).join('; ');
            return [
                d.toLocaleDateString(),
                d.toLocaleTimeString(),
                `"${itemsSummary}"`,
                s.total.toFixed(2),
                (s.profit || 0).toFixed(2)
            ];
        });

        Utils.exportToCSV([header, ...rows], `sales_report_${period}_${new Date().toISOString().split('T')[0]}.csv`);
    }
};

const UsedDeviceManager = {
    editDeviceId: null,

    render() {
        const q = document.getElementById('used-search').value.toLowerCase();
        const list = document.getElementById('used-device-list');

        const filtered = App.state.used_devices.filter(i =>
            i.model.toLowerCase().includes(q) || i.imei.includes(q)
        );

        if (filtered.length === 0) {
            list.innerHTML = `<tr><td colspan="6" class="p-8 text-center text-slate-400">No devices found.</td></tr>`;
            return;
        }

        list.innerHTML = filtered.map(item => `
            <tr class="hover:bg-slate-50 dark:hover:bg-slate-700/50 transition border-b border-slate-100 dark:border-slate-700 last:border-0 ${item.status === 'Sold' ? 'opacity-60 bg-slate-50 dark:bg-slate-800' : ''}">
                <td class="p-4" data-label="Device">
                    <div class="font-bold text-slate-800 dark:text-white">${item.model}</div>
                    <div class="font-mono text-xs text-slate-400">IMEI: ${item.imei}</div>
                    <div class="text-[10px] text-slate-500 mt-1">${item.warranty}</div>
                </td>
                <td class="p-4" data-label="Condition">
                   <span class="px-2 py-1 rounded text-xs font-bold 
                        ${item.condition === 'A' ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400' :
                item.condition === 'B' ? 'bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400' :
                    'bg-rose-100 text-rose-600 dark:bg-rose-900/30 dark:text-rose-400'}">
                        Grade ${item.condition}
                   </span>
                </td>
                <td class="p-4 text-xs" data-label="Source">
                    <div class="font-bold text-slate-700 dark:text-slate-300">${item.source.name}</div>
                    <div class="text-slate-400">${item.source.id_card}</div>
                </td>
                <td class="p-4 text-sm" data-label="Price">
                     <div><span class="font-bold text-emerald-600 dark:text-emerald-400 text-lg">${Utils.formatCurrency(item.price)}</span></div>
                </td>
                <td class="p-4 text-center" data-label="Status">
                     <span class="px-2 py-1 rounded text-[10px] uppercase font-black ${item.status === 'In Stock' ? 'bg-indigo-100 text-indigo-600 dark:bg-indigo-900/30 dark:text-indigo-400' : 'bg-slate-200 text-slate-500'}">
                        ${item.status}
                    </span>
                </td>
                <td class="p-4 text-right" data-label="Action">
                    <button onclick="UsedDeviceManager.editDevice('${item.id}')" class="text-slate-400 hover:text-indigo-600 transition p-2" title="Edit Device">✏️</button>
                    <button onclick="UsedDeviceManager.viewItem('${item.id}')" class="bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 px-3 py-1 rounded text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-600 transition mr-2">View</button>
                    ${item.status === 'In Stock' ? `
                        <button onclick="UsedDeviceManager.markAsSold('${item.id}')" class="bg-emerald-500 text-white px-3 py-1 rounded text-xs font-bold hover:bg-emerald-600 transition">Sold</button>
                    ` : '<span class="text-xs font-bold text-slate-400">SOLD</span>'}
                     <button onclick="UsedDeviceManager.deleteItem('${item.id}')" class="text-slate-300 hover:text-rose-500 transition p-2 ml-2" title="Delete">🗑️</button>
                </td>
            </tr>
        `).join('');
    },

    async saveUsedDevice() {
        const name = document.getElementById('u-cust-name').value.trim();
        const cnic = document.getElementById('u-cust-cnic').value.trim();
        const phone = document.getElementById('u-cust-phone').value.trim();
        const addr = document.getElementById('u-cust-address').value.trim();

        const company = document.getElementById('u-company').value.trim();
        const model = document.getElementById('u-model').value.trim();
        const color = document.getElementById('u-color').value.trim();
        const imei = document.getElementById('u-imei').value.trim();
        const imei2 = document.getElementById('u-imei2').value.trim();

        const condition = document.getElementById('u-condition').value;
        const warranty = document.getElementById('u-warranty').value;

        const cost = parseFloat(document.getElementById('u-cost').value);
        const price = parseFloat(document.getElementById('u-price').value);

        if (!name || !cnic || !company || !model || !imei || isNaN(cost) || isNaN(price)) {
            return Utils.showToast("Please fill all required fields", 'error');
        }

        // Check for Duplicate IMEI in Stock
        const duplicate = App.state.used_devices.find(d => (d.imei === imei || (imei2 && d.imei2 === imei2)) && d.status === 'In Stock');
        if (duplicate) return Utils.showToast("Error: This IMEI is already In Stock!", 'error');

        try {
            if (this.editDeviceId) {
                // Explicit Edit Mode
                await db.collection("used_devices").doc(this.editDeviceId).update({
                    company, model, color, imei, imei2, condition, warranty,
                    source: { name, id_card: cnic, phone, address: addr },
                    cost, price
                });
                Utils.showToast("Device Details Updated!", 'success');
            } else {
                // Create new item
                await db.collection("used_devices").add({
                    company, model, color, imei, imei2, condition, warranty,
                    source: { name, id_card: cnic, phone, address: addr },
                    cost, price,
                    status: 'In Stock',
                    date_added: new Date().toISOString()
                });
                Utils.showToast("Device Purchased & Added to Stock", 'success');
            }

            UIManager.closeModal('buy-device-modal');
            document.querySelectorAll('#buy-device-modal input').forEach(i => i.value = '');
        } catch (e) {
            Utils.showToast("Error saving: " + e.message, 'error');
        }
    },

    async markAsSold(id) {
        if (!confirm("Mark this device as SOLD?")) return;
        const device = App.state.used_devices.find(d => d.id === id);
        if (!device) return Utils.showToast("Device not found locally", 'error');

        try {
            const batch = db.batch();
            const deviceRef = db.collection("used_devices").doc(id);
            batch.update(deviceRef, { status: 'Sold' });

            const saleRef = db.collection("sales").doc();
            batch.set(saleRef, {
                date: new Date().toISOString(),
                total: parseFloat(device.price) || 0,
                profit: (parseFloat(device.price) || 0) - (parseFloat(device.cost) || 0),
                items: [{
                    id: device.id,
                    name: `${device.company} ${device.model}`,
                    price: device.price || 0,
                    cost: device.cost || 0,
                    qty: 1,
                    type: 'used'
                }]
            });

            await batch.commit();
            Utils.showToast("Device marked as Sold & Sale recorded", 'success');
        } catch (e) {
            Utils.showToast("Operation Failed: " + e.message, 'error');
        }
    },

    async deleteItem(id) {
        if (!confirm("Permanently delete this record?")) return;
        try {
            await db.collection("used_devices").doc(id).delete();
            Utils.showToast("Record deleted", 'success');
        } catch (e) {
            Utils.showToast(e.message, 'error');
        }
    },



    editDevice(id) {
        const item = App.state.used_devices.find(i => i.id === id);
        if (!item) return;

        this.editDeviceId = id;
        document.getElementById('u-cust-name').value = item.source.name;
        document.getElementById('u-cust-cnic').value = item.source.id_card;
        document.getElementById('u-cust-phone').value = item.source.phone || '';
        document.getElementById('u-cust-address').value = item.source.address || '';

        document.getElementById('u-company').value = item.company || '';
        document.getElementById('u-model').value = item.model;
        document.getElementById('u-color').value = item.color || '';
        document.getElementById('u-imei').value = item.imei;
        document.getElementById('u-imei2').value = item.imei2 || '';

        document.getElementById('u-condition').value = item.condition;
        document.getElementById('u-warranty').value = item.warranty;

        document.getElementById('u-cost').value = item.cost;
        document.getElementById('u-price').value = item.price;

        document.getElementById('used-modal-title').innerText = "Edit Device Details";
        document.getElementById('used-modal-submit').innerText = "UPDATE DEVICE";

        UIManager.openModal('buy-device-modal');
    },

    viewItem(id) {
        const item = App.state.used_devices.find(i => i.id === id);
        if (!item) return;

        // Populate Modal
        document.getElementById('v-company').innerText = item.company || '';
        document.getElementById('v-model').innerText = item.model;
        document.getElementById('v-model-detail').innerText = item.model;
        document.getElementById('v-color').innerText = item.color || '-';
        document.getElementById('v-status').innerText = item.status;
        document.getElementById('v-status').className = `px-2 py-0.5 rounded text-[10px] uppercase font-black ${item.status === 'In Stock' ? 'bg-indigo-100 text-indigo-600 dark:bg-indigo-900/30 dark:text-indigo-400' : 'bg-slate-200 text-slate-500 dark:bg-slate-700 dark:text-slate-400'}`;

        document.getElementById('v-imei').innerText = item.imei;
        document.getElementById('v-imei2').innerText = item.imei2 || '-';
        document.getElementById('v-condition').innerText = `Grade ${item.condition}`;
        document.getElementById('v-warranty').innerText = item.warranty;

        document.getElementById('v-cust-name').innerText = item.source.name;
        document.getElementById('v-cust-phone').innerText = item.source.phone || '-';
        document.getElementById('v-cust-cnic').innerText = item.source.id_card;
        document.getElementById('v-cust-address').innerText = item.source.address || '-';

        document.getElementById('v-cost').innerText = Utils.formatCurrency(item.cost);
        document.getElementById('v-price').innerText = Utils.formatCurrency(item.price);
        document.getElementById('v-margin').innerText = Utils.formatCurrency(item.price - item.cost);

        // Reset Privacy Toggle (Hidden by default)
        document.getElementById('v-financials-blur').classList.add('filter', 'blur-md');
        document.getElementById('v-btn-toggle').innerText = '👁️ Show';

        UIManager.openModal('view-device-modal');
    },

    toggleFinancials() {
        const container = document.getElementById('v-financials-blur');
        const btn = document.getElementById('v-btn-toggle');

        if (container.classList.contains('blur-md')) {
            container.classList.remove('filter', 'blur-md');
            btn.innerText = '🔒 Hide';
        } else {
            container.classList.add('filter', 'blur-md');
            btn.innerText = '👁️ Show';
        }
    },

    exportUsedDevices() {
        const S = Utils.csvSafe;
        const header = ["Date Purchased", "Customer Name", "Phone", "CNIC", "Address", "Company", "Model", "IMEI 1", "IMEI 2", "Condition", "Cost", "Price", "Status"];
        const rows = App.state.used_devices.map(d => [
            S(d.date_added.split('T')[0]),
            S(d.source?.name || ''),
            S(d.source?.phone || ''),
            S(d.source?.id_card || ''),
            S(d.source?.address || ''),
            S(d.company),
            S(d.model),
            S(d.imei),
            S(d.imei2 || ''),
            S(d.condition),
            (d.cost || 0).toFixed(2),
            (d.price || 0).toFixed(2),
            S(d.status)
        ]);

        Utils.exportToCSV([header, ...rows], `used_devices_export_${new Date().toISOString().split('T')[0]}.csv`);
    }
};

const UIManager = {
    scanner: null,

    showSkeleton(containerId, count = 5) {
        const container = document.getElementById(containerId);
        if (!container) return;
        container.innerHTML = Array(count).fill(0).map(() => `
            <div class="p-4 skeleton rounded-2xl mb-4 h-24"></div>
        `).join('');
    },

    init() {
        // Load saved theme
        if (localStorage.getItem('theme') === 'dark' || (!('theme' in localStorage) && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
            document.documentElement.classList.add('dark');
            if (document.getElementById('theme-icon')) document.getElementById('theme-icon').innerText = '☀️';
        } else {
            document.documentElement.classList.remove('dark');
            if (document.getElementById('theme-icon')) document.getElementById('theme-icon').innerText = '🌙';
        }
    },

    toggleTheme() {
        if (document.documentElement.classList.contains('dark')) {
            document.documentElement.classList.remove('dark');
            localStorage.setItem('theme', 'light');
            document.getElementById('theme-icon').innerText = '🌙';
        } else {
            document.documentElement.classList.add('dark');
            localStorage.setItem('theme', 'dark');
            document.getElementById('theme-icon').innerText = '☀️';
        }
    },

    showApp() {
        document.getElementById('auth-screen').classList.add('hidden');
        document.getElementById('app-screen').classList.remove('hidden');
    },

    showAuth() {
        document.getElementById('auth-screen').classList.remove('hidden');
        document.getElementById('app-screen').classList.add('hidden');
    },

    switchTab(id) {
        // 1. Force Scroll to Top of Window
        window.scrollTo(0, 0);

        // 2. Clear all previous active states
        document.querySelectorAll('.tab-content').forEach(t => {
            t.classList.remove('active');
            t.scrollTop = 0; // Reset internal scroll of each tab
        });
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('btn-active'));

        // 3. Set new active tab
        const activeTab = document.getElementById(id);
        if (activeTab) {
            activeTab.classList.add('active');
            activeTab.scrollTop = 0; // Explicitly ensure we are at top
        }

        const desktopBtn = document.getElementById('btn-' + id);
        if (desktopBtn) desktopBtn.classList.add('btn-active');

        const mobileBtn = document.getElementById('mob-btn-' + id);
        if (mobileBtn) mobileBtn.classList.add('btn-active');

        // Stop scanner if leaving POS
        if (id !== 'pos') this.stopScanner();

        // Specific Tab Actions
        if (id === 'pos') {
            setTimeout(() => {
                const searchInput = document.getElementById('pos-search');
                if (searchInput) {
                    searchInput.focus();
                    // Ensure focus doesn't cause scroll
                    window.scrollTo(0, 0);
                    if (activeTab) activeTab.scrollTop = 0;
                }
            }, 100);
        }
        if (id === 'dashboard') DashboardManager.updateStats();
        if (id === 'used-entries') UsedDeviceManager.render();
        if (id === 'repair-section') RepairManager.render();
        if (id === 'expenses-tab') ExpenseManager.render();
    },

    openModal(id) { document.getElementById(id).classList.remove('hidden'); },

    closeModal(id) {
        document.getElementById(id).classList.add('hidden');
        if (id === 'receipt-modal' || id === 'repair-receipt-modal') {
            ['printing-receipt', 'printing-repair', 'printing-report', 'printing-label'].forEach(c => document.body.classList.remove(c));
        }

        // Reset Edit IDs and Modal States
        if (id === 'product-modal') {
            InventoryManager.editItemId = null;
            document.getElementById('product-modal-title').innerText = "Product Registration";
            document.getElementById('product-modal-submit').innerText = "SAVE";
        }
        if (id === 'buy-device-modal') {
            UsedDeviceManager.editDeviceId = null;
            document.getElementById('used-modal-title').innerText = "Buy Used Device";
            document.getElementById('used-modal-submit').innerText = "CONFIRM PURCHASE";
        }
        if (id === 'repair-modal') {
            RepairManager.editTicketId = null;
            document.getElementById('repair-modal-title').innerText = "New Repair Ticket";
            document.getElementById('repair-modal-submit').innerText = "SAVE TICKET";
        }
        if (id === 'expense-modal') {
            // Expenses usually don't need persistent edit mode for now, but keeping clean
            document.getElementById('e-note').value = '';
            document.getElementById('e-amount').value = '';
        }
    },

    startScanner() {
        if (this.scanner) return; // Already running

        // Check if element exists
        if (!document.getElementById("reader")) return;

        this.scanner = new Html5Qrcode("reader");
        this.scanner.start({ facingMode: "environment" }, { fps: 15, qrbox: 250 }, text => {
            document.getElementById('pos-search').value = text;
            POSManager.search();
            this.stopScanner();
            Utils.showToast("Product Scanned", 'success');
        }).catch(err => {
            Utils.showToast("Camera Error: " + err, 'error');
            this.scanner = null;
        });
    },

    stopScanner() {
        if (this.scanner) {
            this.scanner.stop().then(() => {
                this.scanner.clear();
                this.scanner = null;
            }).catch(err => console.error("Failed to stop scanner", err));
        }
    }
};


const RepairManager = {
    editTicketId: null,

    render() {
        const q = document.getElementById('repair-search') ? document.getElementById('repair-search').value.toLowerCase() : '';
        const list = document.getElementById('repair-list');
        if (!list) return;

        const filtered = App.state.repairs.filter(r =>
            r.customerName.toLowerCase().includes(q) ||
            r.phone.includes(q) ||
            r.model.toLowerCase().includes(q)
        ).sort((a, b) => new Date(b.receivedDate) - new Date(a.receivedDate));

        // Update Metrics
        const pending = App.state.repairs.filter(r => r.status === 'Pending' || r.status === 'In Progress').length;
        const ready = App.state.repairs.filter(r => r.status === 'Fixed').length;
        const todayStr = new Date().toISOString().split('T')[0];
        const deliveredToday = App.state.repairs.filter(r => r.status === 'Delivered' && (r.updatedAt || r.receivedDate).includes(todayStr)).length;

        // Count overdue tickets (not Delivered/Cancelled and past delivery date)
        const overdueCount = App.state.repairs.filter(r =>
            r.status !== 'Delivered' && r.status !== 'Cancelled' &&
            new Date(r.deliveryDate) < new Date(todayStr)
        ).length;

        if (document.getElementById('stat-repair-pending')) document.getElementById('stat-repair-pending').innerText = pending;
        if (document.getElementById('stat-repair-ready')) document.getElementById('stat-repair-ready').innerText = ready;
        if (document.getElementById('stat-repair-delivered')) document.getElementById('stat-repair-delivered').innerText = deliveredToday;

        // Update overdue badge on tab buttons
        const badgeHTML = overdueCount > 0
            ? `<span class="ml-1 px-1.5 py-0.5 text-[9px] font-black bg-rose-500 text-white rounded-full animate-pulse">${overdueCount}</span>`
            : '';
        const desktopBtn = document.getElementById('btn-repair-section');
        const mobileBtn = document.getElementById('mob-btn-repair-section');
        if (desktopBtn) desktopBtn.innerHTML = `Repair${badgeHTML}`;
        if (mobileBtn) mobileBtn.innerHTML = `<span class="text-lg">🔧</span><span class="text-[10px] font-black uppercase">Repair${badgeHTML}</span>`;

        if (filtered.length === 0) {
            list.innerHTML = `<tr><td colspan="6" class="p-8 text-center text-slate-400">No repair tickets found.</td></tr>`;
            return;
        }

        list.innerHTML = filtered.map(item => {
            let statusColor = 'bg-slate-200 text-slate-500';
            if (item.status === 'Pending') statusColor = 'bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400';
            if (item.status === 'In Progress') statusColor = 'bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400';
            if (item.status === 'Fixed') statusColor = 'bg-indigo-100 text-indigo-600 dark:bg-indigo-900/30 dark:text-indigo-400';
            if (item.status === 'Delivered') statusColor = 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400';
            if (item.status === 'Cancelled') statusColor = 'bg-rose-100 text-rose-600 dark:bg-rose-900/30 dark:text-rose-400';

            // Overdue detection
            const deliveryDate = new Date(item.deliveryDate);
            const today = new Date(todayStr);
            const isOverdue = deliveryDate < today && item.status !== 'Delivered' && item.status !== 'Cancelled';
            const isDueToday = item.deliveryDate === todayStr && item.status !== 'Delivered' && item.status !== 'Cancelled';

            // Row highlight class
            const rowClass = isOverdue
                ? 'bg-rose-50 dark:bg-rose-900/10 border-l-4 border-l-rose-500'
                : isDueToday
                    ? 'bg-amber-50 dark:bg-amber-900/10 border-l-4 border-l-amber-500'
                    : '';

            // Overdue/Today badge
            const dateBadge = isOverdue
                ? '<span class="px-1 py-0.5 bg-rose-500 text-white text-[8px] font-black rounded uppercase ml-1">OVERDUE</span>'
                : isDueToday
                    ? '<span class="px-1 py-0.5 bg-amber-500 text-white text-[8px] font-black rounded uppercase ml-1">TODAY</span>'
                    : '';

            // WhatsApp Ready button (only for Fixed status)
            const whatsappBtn = item.status === 'Fixed'
                ? `<button onclick="RepairManager.sendReadyAlert('${item.id}')" class="text-emerald-500 hover:text-emerald-700 transition p-2" title="Send Ready Alert via WhatsApp">📱</button>`
                : '';

            return `
            <tr class="hover:bg-slate-50 dark:hover:bg-slate-700/50 transition border-b border-slate-100 dark:border-slate-700 last:border-0 ${rowClass}">
                <td class="p-4" data-label="Customer">
                    <div class="font-bold text-slate-800 dark:text-white">${item.customerName}</div>
                    <div class="text-[10px] text-slate-400 font-mono">${item.phone}</div>
                </td>
                <td class="p-4" data-label="Device">
                    <div class="font-bold text-indigo-600 dark:text-indigo-400 text-xs">${item.model}</div>
                     <div class="text-[10px] text-slate-500 truncate max-w-[150px]">${item.problem}</div>
                </td>
                <td class="p-4 text-[10px]" data-label="Dates">
                    <div class="text-slate-400">In: ${new Date(item.receivedDate).toLocaleDateString()}</div>
                    <div class="font-bold ${isOverdue ? 'text-rose-500' : isDueToday ? 'text-amber-600' : 'text-emerald-600'}">Est: ${new Date(item.deliveryDate).toLocaleDateString()}${dateBadge}</div>
                </td>
                <td class="p-4 font-bold text-slate-700 dark:text-slate-300 text-sm" data-label="Cost">
                    ${Utils.formatCurrency(item.cost)}
                </td>
                <td class="p-4 text-center" data-label="Status">
                    <select onchange="RepairManager.updateStatus('${item.id}', this.value)" 
                        class="px-2 py-1 rounded text-[10px] uppercase font-black border-none outline-none cursor-pointer ${statusColor}">
                        <option value="Pending" ${item.status === 'Pending' ? 'selected' : ''}>Pending</option>
                        <option value="In Progress" ${item.status === 'In Progress' ? 'selected' : ''}>In Progress</option>
                        <option value="Fixed" ${item.status === 'Fixed' ? 'selected' : ''}>Fixed</option>
                        <option value="Delivered" ${item.status === 'Delivered' ? 'selected' : ''}>Delivered</option>
                        <option value="Cancelled" ${item.status === 'Cancelled' ? 'selected' : ''}>Cancelled</option>
                    </select>
                </td>
                <td class="p-4 text-right" data-label="Action">
                    <button onclick="RepairManager.editTicket('${item.id}')" class="text-slate-400 hover:text-indigo-600 transition p-2" title="Edit Ticket">✏️</button>
                    ${whatsappBtn}
                    <button onclick="RepairManager.printTicket('${item.id}')" class="text-slate-400 hover:text-indigo-600 transition p-2" title="Print Ticket">🖨️</button>
                    <button onclick="RepairManager.deleteTicket('${item.id}')" class="text-slate-300 hover:text-rose-500 transition p-2" title="Delete">🗑️</button>
                </td>
            </tr>
        `}).join('');
    },

    async saveTicket() {
        const customerName = document.getElementById('r-cust-name').value.trim();
        const phone = document.getElementById('r-cust-phone').value.trim();
        const model = document.getElementById('r-device-model').value.trim();
        const problem = document.getElementById('r-problem').value.trim();
        const password = document.getElementById('r-device-pass').value.trim();
        const cost = parseFloat(document.getElementById('r-cost').value) || 0;
        const finalCost = parseFloat(document.getElementById('r-final-cost').value) || cost;
        const status = document.getElementById('r-status').value;
        const deliveryDate = document.getElementById('r-delivery-date').value;

        if (!customerName || !model || !phone) return Utils.showToast("Customer Name, Phone and Model required", 'error');
        if (!deliveryDate) return Utils.showToast("Please select delivery date", 'error');

        const btn = document.querySelector('#repair-modal button[onclick*="saveTicket"]');
        const originalText = btn.innerText;
        btn.innerText = "SAVING...";
        btn.disabled = true;

        try {
            if (this.editTicketId) {
                // Explicit Edit Mode
                await db.collection("repairs").doc(this.editTicketId).update({
                    customerName, phone, model, problem, password, cost, finalCost, deliveryDate
                });
                Utils.showToast("Repair Ticket Updated!", 'success');
            } else {
                // Create new item
                await db.collection("repairs").add({
                    customerName, phone, model, problem, password, cost, finalCost, status, deliveryDate,
                    receivedDate: new Date().toISOString()
                });
                Utils.showToast("Repair Ticket Created!", 'success');
            }

            UIManager.closeModal('repair-modal');
            document.querySelectorAll('#repair-modal input, #repair-modal textarea').forEach(i => i.value = '');
        } catch (e) {
            Utils.showToast(e.message, 'error');
        } finally {
            btn.innerText = originalText;
            btn.disabled = false;
        }
    },

    async updateStatus(id, newStatus) {
        try {
            let finalCost = null;

            // Handle Bargaining at Delivery
            if (newStatus === 'Delivered') {
                const item = App.state.repairs.find(r => r.id === id);
                finalCost = item.finalCost || item.cost;
            }
            const updateData = { status: newStatus, updatedAt: new Date().toISOString() };
            if (finalCost !== null) updateData.finalCost = finalCost;

            await db.collection("repairs").doc(id).update(updateData);
            Utils.showToast(`Status updated to ${newStatus}`, 'success');

            // Notify Customer if Fixed
            if (newStatus === 'Fixed') {
                const item = App.state.repairs.find(r => r.id === id);
                if (item) {
                    let message = `*GOOD NEWS! ${ShopConfig.name}*\n\n`;
                    message += `Dear *${item.customerName}*, your device (*${item.model}*) is now *FIXED* and ready for collection! 🎉\n\n`;
                    message += `*Total Amount:* ${Utils.formatCurrency(item.finalCost || item.cost)}\n`;
                    message += `📍 ${ShopConfig.address}\n`;
                    message += `📞 ${ShopConfig.phone}\n\n`;
                    message += `Please bring your repair token for collection.`;

                    setTimeout(() => {
                        Utils.sendWhatsApp(item.phone, message);
                    }, 1000);
                }
            }
        } catch (e) {
            Utils.showToast(e.message, 'error');
        }
    },

    async deleteTicket(id) {
        if (!confirm("Delete this repair ticket?")) return;
        try {
            await db.collection("repairs").doc(id).delete();
            Utils.showToast("Ticket Deleted", 'success');
        } catch (e) {
            Utils.showToast(e.message, 'error');
        }
    },

    editTicket(id) {
        const item = App.state.repairs.find(r => r.id === id);
        if (!item) return;

        this.editTicketId = id;
        document.getElementById('r-cust-name').value = item.customerName;
        document.getElementById('r-cust-phone').value = item.phone;
        document.getElementById('r-device-model').value = item.model;
        document.getElementById('r-problem').value = item.problem;
        document.getElementById('r-device-pass').value = item.password || '';
        document.getElementById('r-cost').value = item.cost;
        document.getElementById('r-final-cost').value = item.finalCost || item.cost;
        document.getElementById('r-delivery-date').value = item.deliveryDate;

        document.getElementById('repair-modal-title').innerText = "Edit Repair Ticket";
        document.getElementById('repair-modal-submit').innerText = "UPDATE TICKET";

        UIManager.openModal('repair-modal');
    },

    printTicket(id) {
        const item = App.state.repairs.find(r => r.id === id);
        if (!item) return Utils.showToast("Record not found", 'error');

        // Populate Modal
        document.getElementById('rep-id').innerText = item.id.slice(-6).toUpperCase();
        document.getElementById('rep-cust').innerText = item.customerName;
        document.getElementById('rep-phone').innerText = item.phone;
        document.getElementById('rep-device').innerText = item.model;
        document.getElementById('rep-problem').innerText = item.problem;
        document.getElementById('rep-cost').innerText = Utils.formatCurrency(item.cost);
        document.getElementById('rep-delivery').innerText = new Date(item.deliveryDate).toLocaleDateString();

        // Prepare for print — clean stale classes first
        ['printing-receipt', 'printing-repair', 'printing-report', 'printing-label'].forEach(c => document.body.classList.remove(c));
        document.body.classList.add('printing-repair');
        UIManager.openModal('repair-receipt-modal');

        // Trigger Print, clean up after
        setTimeout(() => {
            Utils.printElement('repair-receipt-modal', 'Repair Token');
        }, 500);
    },

    sendWhatsAppToken(id) {
        // If no ID provided, we are likely in the modal, try to get from UI or state
        // For simplicity, RepairManager.printTicket already populates fields.
        const custName = document.getElementById('rep-cust').innerText;
        const phone = document.getElementById('rep-phone').innerText;
        const device = document.getElementById('rep-device').innerText;
        const problem = document.getElementById('rep-problem').innerText;
        const cost = document.getElementById('rep-cost').innerText;
        const ticketId = document.getElementById('rep-id').innerText;

        let message = `*REPAIR TOKEN - ${ShopConfig.name}*\n\n`;
        message += `*Ticket ID:* ${ticketId}\n`;
        message += `*Customer:* ${custName}\n`;
        message += `*Device:* ${device}\n`;
        message += `*Problem:* ${problem}\n`;
        message += `*Estimated Cost:* ${cost}\n\n`;
        message += `We will notify you once your device is ready.\n`;
        Utils.sendWhatsApp(phone, message);
        Utils.showToast("WhatsApp token sent!", "success");
    },

    exportRepairs() {
        const S = Utils.csvSafe;
        const header = ["Date Received", "Customer", "Phone", "Device", "Problem", "Status", "Cost", "Delivery Date"];
        const rows = App.state.repairs.map(r => [
            S(r.receivedDate.split('T')[0]),
            S(r.customerName),
            S(r.phone),
            S(r.model),
            S(r.problem),
            S(r.status),
            (r.cost || 0).toFixed(2),
            S(r.deliveryDate)
        ]);

        Utils.exportToCSV([header, ...rows], `repairs_export_${new Date().toISOString().split('T')[0]}.csv`);
    },

    sendReadyAlert(id) {
        const item = App.state.repairs.find(r => r.id === id);
        if (!item) return Utils.showToast("Record not found", 'error');

        let message = `*✅ Device Ready for Pickup!*\n\n`;
        message += `Dear *${item.customerName}*,\n\n`;
        message += `Your *${item.model}* has been repaired and is ready for collection from *${ShopConfig.name}*.\n\n`;
        message += `📍 *Location:* ${ShopConfig.address}\n`;
        message += `📞 *Contact:* ${ShopConfig.phone}\n`;
        message += `💰 *Cost:* ${Utils.formatCurrency(item.cost)}\n\n`;
        message += `Please collect at your earliest convenience. Thank you! 🙏`;

        Utils.sendWhatsApp(item.phone, message);
        Utils.showToast("Ready alert sent!", "success");
    }
};

const ExpenseManager = {
    render() {
        const list = document.getElementById('expense-list');
        if (!list) return;

        const sorted = (App.state.expenses || []).sort((a, b) => new Date(b.date) - new Date(a.date));

        if (sorted.length === 0) {
            list.innerHTML = `<tr><td colspan="5" class="p-8 text-center text-slate-400 text-sm italic">No expenses recorded yet.</td></tr>`;
            return;
        }

        list.innerHTML = sorted.map(e => `
            <tr class="hover:bg-slate-50 dark:hover:bg-slate-700/50 transition border-b border-slate-100 dark:border-slate-700 last:border-0 text-sm">
                <td class="p-4" data-label="Date">
                    <span class="text-slate-500 font-mono">${new Date(e.date).toLocaleDateString()}</span>
                </td>
                <td class="p-4" data-label="Category">
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-600">${e.category}</span>
                </td>
                <td class="p-4 text-slate-600 dark:text-slate-400" data-label="Note">
                    ${e.note || '-'}
                </td>
                <td class="p-4 font-black text-rose-500" data-label="Amount">
                    ${Utils.formatCurrency(e.amount)}
                </td>
                <td class="p-4 text-right" data-label="Action">
                    <button onclick="ExpenseManager.deleteExpense('${e.id}')" class="text-slate-300 hover:text-rose-500 transition p-2" title="Delete">🗑️</button>
                </td>
            </tr>
        `).join('');
    },

    async saveExpense() {
        const date = document.getElementById('e-date').value;
        const category = document.getElementById('e-category').value;
        const note = document.getElementById('e-note').value.trim();
        const amount = parseFloat(document.getElementById('e-amount').value);

        if (!date || !amount || amount <= 0) {
            return Utils.showToast("Please provide date and valid amount", 'error');
        }

        try {
            await db.collection("expenses").add({
                date, category, note, amount,
                createdAt: new Date().toISOString()
            });
            Utils.showToast("Expense Recorded", 'success');
            UIManager.closeModal('expense-modal');

            // Clear inputs
            document.getElementById('e-note').value = '';
            document.getElementById('e-amount').value = '';
        } catch (err) {
            Utils.showToast("Error saving: " + err.message, 'error');
        }
    },

    async deleteExpense(id) {
        if (!confirm("Delete this expense record?")) return;
        try {
            await db.collection("expenses").doc(id).delete();
            Utils.showToast("Expense Deleted", 'success');
        } catch (err) {
            Utils.showToast(err.message, 'error');
        }
    }
};

const GlobalSearch = {
    handleInput: Utils.debouncer(function (query) {
        const container = document.getElementById('global-search-results');
        if (!query || query.length < 2) {
            container.innerHTML = '';
            container.classList.add('hidden');
            return;
        }

        const q = query.toLowerCase();
        const results = {
            inventory: App.state.inventory.filter(i => i.name.toLowerCase().includes(q) || i.barcode.includes(q)),
            used_devices: App.state.used_devices.filter(d => d.model.toLowerCase().includes(q) || d.imei.includes(q)),
            repairs: App.state.repairs.filter(r => r.customerName.toLowerCase().includes(q) || r.phone.includes(q) || r.model.toLowerCase().includes(q))
        };

        this.renderResults(results);
    }, 300),

    renderResults(results) {
        const container = document.getElementById('global-search-results');
        let html = '';

        const hasResults = results.inventory.length > 0 || results.used_devices.length > 0 || results.repairs.length > 0;

        if (!hasResults) {
            html = `<div class="p-4 text-center text-slate-400 text-xs">No matches found for "${document.getElementById('global-search').value}"</div>`;
        } else {
            // Inventory
            if (results.inventory.length > 0) {
                html += `<div class="p-2 bg-slate-50 dark:bg-slate-700/50 text-[10px] font-black text-slate-400 uppercase tracking-widest">Inventory</div>`;
                html += results.inventory.slice(0, 5).map(i => `
                    <div onclick="GlobalSearch.goTo('inventory', '${i.id}')" class="p-3 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 cursor-pointer border-b dark:border-slate-700 last:border-0 flex justify-between items-center group">
                        <div>
                            <div class="text-xs font-bold dark:text-white group-hover:text-indigo-600 transition">${i.name}</div>
                            <div class="text-[9px] text-slate-400 font-mono">${i.barcode}</div>
                        </div>
                        <div class="text-[10px] font-bold text-indigo-500">${Utils.formatCurrency(i.price)}</div>
                    </div>
                `).join('');
            }

            // Used Devices
            if (results.used_devices.length > 0) {
                html += `<div class="p-2 bg-slate-50 dark:bg-slate-700/50 text-[10px] font-black text-slate-400 uppercase tracking-widest border-t dark:border-slate-700">Used Devices</div>`;
                html += results.used_devices.slice(0, 5).map(d => `
                    <div onclick="GlobalSearch.goTo('used-entries', '${d.id}')" class="p-3 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 cursor-pointer border-b dark:border-slate-700 last:border-0 flex justify-between items-center group">
                        <div>
                            <div class="text-xs font-bold dark:text-white group-hover:text-emerald-600 transition">${d.model}</div>
                            <div class="text-[9px] text-slate-400 font-mono">IMEI: ${d.imei}</div>
                        </div>
                        <div class="text-[9px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-500">${d.status}</div>
                    </div>
                `).join('');
            }

            // Repairs
            if (results.repairs.length > 0) {
                html += `<div class="p-2 bg-slate-50 dark:bg-slate-700/50 text-[10px] font-black text-slate-400 uppercase tracking-widest border-t dark:border-slate-700">Repair Tickets</div>`;
                html += results.repairs.slice(0, 5).map(r => `
                    <div onclick="GlobalSearch.goTo('repair-section', '${r.id}')" class="p-3 hover:bg-amber-50 dark:hover:bg-amber-900/20 cursor-pointer border-b dark:border-slate-700 last:border-0 flex justify-between items-center group">
                        <div>
                            <div class="text-xs font-bold dark:text-white group-hover:text-amber-600 transition">${r.customerName}</div>
                            <div class="text-[9px] text-slate-400">${r.model} - <span class="font-mono">${r.phone}</span></div>
                        </div>
                        <div class="text-[9px] font-black uppercase text-amber-500">${r.status}</div>
                    </div>
                `).join('');
            }
        }

        container.innerHTML = html;
        container.classList.remove('hidden');
    },

    goTo(tabId, itemId) {
        UIManager.switchTab(tabId);
        document.getElementById('global-search').value = '';
        document.getElementById('global-search-results').classList.add('hidden');

        // Highlight logic (optional but nice)
        // For now, just searching in the tab's internal search bar to "find" it
        if (tabId === 'inventory') {
            const item = App.state.inventory.find(i => i.id === itemId);
            if (item) {
                document.getElementById('inv-search').value = item.barcode;
                InventoryManager.render();
            }
        } else if (tabId === 'used-entries') {
            const item = App.state.used_devices.find(i => i.id === itemId);
            if (item) {
                document.getElementById('used-search').value = item.imei;
                UsedDeviceManager.render();
            }
        } else if (tabId === 'repair-section') {
            const item = App.state.repairs.find(i => i.id === itemId);
            if (item) {
                document.getElementById('repair-search').value = item.phone;
                RepairManager.render();
            }
        }
    }
};

// ==========================================
// EXPOSE TO WINDOW (FOR HTML EVENTS)
// ==========================================

// Auth
window.loginUser = () => AuthManager.login(document.getElementById('login-email').value, document.getElementById('login-pass').value);
window.registerUser = () => AuthManager.register(document.getElementById('login-email').value, document.getElementById('login-pass').value);
window.logoutUser = () => AuthManager.logout();

// Navigation
window.switchTab = (id) => UIManager.switchTab(id);

// Inventory
window.renderInventory = Utils.debouncer(() => InventoryManager.render(), 300);
window.saveProduct = () => InventoryManager.saveProduct();
window.deleteItem = (id) => InventoryManager.deleteItem(id);
window.openModal = (id) => UIManager.openModal(id);
window.closeModal = (id) => UIManager.closeModal(id);

// POS
window.startScanner = () => UIManager.startScanner();
window.searchPOS = () => POSManager.search(); // This is already debounced in the manager
window.addToCart = (id) => POSManager.addToCart(id);
window.checkout = () => POSManager.checkout();

// Dashboard
window.onPeriodChange = () => DashboardManager.onPeriodChange();
window.generateReport = () => DashboardManager.generateReport(true);
window.printLatestReport = () => {
    // Determine which section to print
    const summarySection = document.getElementById('report-summary-section');
    const transactionsSection = document.getElementById('recent-transactions-section');
    const isSummaryVisible = summarySection && !summarySection.classList.contains('hidden');

    const sourceSection = isSummaryVisible ? summarySection : transactionsSection;
    if (!sourceSection) return Utils.showToast('No report data to print', 'error');

    // Get current stats from the dashboard cards
    const stats = {
        revenue: document.getElementById('stat-revenue')?.innerText || 'Rs. 0.00',
        repairs: document.getElementById('stat-repair-income')?.innerText || 'Rs. 0.00',
        expenses: document.getElementById('stat-expenses')?.innerText || 'Rs. 0.00',
        profit: document.getElementById('stat-profit')?.innerText || 'Rs. 0.00',
        gross: document.getElementById('report-gross-profit')?.innerText || 'Rs. 0.00'
    };

    // Create a temporary hidden div just to hold the report content for formatting
    let tempReport = document.getElementById('temp-report-box');
    if (tempReport) tempReport.remove();
    tempReport = document.createElement('div');
    tempReport.id = 'temp-report-box';
    tempReport.className = 'hidden';

    // Clone and clean
    const clone = sourceSection.cloneNode(true);
    clone.classList.remove('hidden');
    clone.querySelectorAll('button, .no-print').forEach(el => el.remove());
    clone.querySelectorAll('th:last-child, td:last-child').forEach(el => {
        if (el.textContent.trim() === 'Action' || el.querySelector('button')) el.remove();
    });

    const titleStr = isSummaryVisible ? 'Sale Summary Report' : 'Recent Transactions';

    // BUILD THE BRANDED REPORT HTML
    tempReport.innerHTML = `
        <div class="text-center mb-6 border-b-2 border-slate-900 pb-4">
            <img src="Zeeshan Khan Brother-logo-transparent.png" alt="Logo" class="mx-auto h-16 mb-2">
            <h1 class="text-2xl font-black uppercase text-slate-800">${ShopConfig.name}</h1>
            <p class="text-xs font-bold text-slate-500 uppercase tracking-widest">Mobile & Laptop Center</p>
            <p class="text-[10px] text-slate-400 mt-1">📍 ${ShopConfig.address} | 📞 ${ShopConfig.phone}</p>
        </div>

        <div class="grid grid-cols-5 gap-2 mb-6 bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div class="text-center">
                <p class="text-[7px] font-black uppercase text-slate-400">Total Rev</p>
                <p class="text-sm font-black text-emerald-600">${stats.revenue}</p>
            </div>
            <div class="text-center">
                <p class="text-[7px] font-black uppercase text-slate-400">Repair Income</p>
                <p class="text-sm font-black text-indigo-600">${stats.repairs}</p>
            </div>
            <div class="text-center">
                <p class="text-[7px] font-black uppercase text-slate-400">Gross Profit</p>
                <p class="text-sm font-black text-indigo-400">${stats.gross}</p>
            </div>
            <div class="text-center">
                <p class="text-[7px] font-black uppercase text-slate-400">Expenses</p>
                <p class="text-sm font-black text-rose-500">${stats.expenses}</p>
            </div>
            <div class="text-center bg-indigo-100/50 rounded-lg">
                <p class="text-[7px] font-black uppercase text-indigo-400">Net Profit</p>
                <p class="text-sm font-black text-slate-900">${stats.profit}</p>
            </div>
        </div>

        <div class="mb-4">
            <h2 class="text-xs font-black uppercase text-slate-500 border-l-4 border-indigo-600 pl-2 mb-2">${titleStr}</h2>
            <p class="text-[8px] text-slate-400 mb-4 italic">Report Period: ${document.getElementById('report-period').value.toUpperCase()} | Generated: ${new Date().toLocaleString()}</p>
        </div>

        <div class="report-content">
            ${clone.innerHTML}
        </div>

        <div class="mt-8 pt-4 border-t border-dashed flex justify-between items-end">
             <div class="text-left">
                <p class="text-[8px] font-black uppercase text-slate-400 mb-8 border-b border-slate-200 pb-1">Verified By (Signature)</p>
                <p class="text-[10px] font-bold text-slate-800 uppercase italic">Zeeshan Khan & Brother 🙏</p>
                <p class="text-[8px] text-slate-400">Mobile & Laptop Center</p>
             </div>
             <div class="text-right">
                <p class="text-[7px] text-slate-300">System Trace: ${Math.random().toString(36).substr(2, 9).toUpperCase()}</p>
                <p class="text-[8px] text-slate-400 italic">Page 1 of 1</p>
             </div>
        </div>
    `;
    document.body.appendChild(tempReport);

    // Isolate and print
    Utils.printElement('temp-report-box', 'Business Report', `
        table { width: 100%; border-collapse: collapse; font-size: 9px; margin-top: 10px; }
        th { background: #f8fafc; text-transform: uppercase; font-size: 8px; font-weight: 900; color: #64748b; }
        th, td { border: 1px solid #e2e8f0; padding: 6px; text-align: left; }
        tfoot td { font-weight: 900; background: #f1f5f9; font-size: 11px; }
        h1 { font-size: 18px !important; margin-bottom: 2px !important; }
        .text-lg { font-size: 14px !important; }
        .mb-6 { margin-bottom: 15px !important; }
        .bg-indigo-50\\/50 { background-color: #f5f3ff !important; }
        .text-emerald-600 { color: #059669 !important; }
        .text-indigo-600 { color: #4f46e5 !important; }
        .text-rose-500 { color: #f43f5e !important; }
        .font-black { font-weight: 900 !important; }
    `);

    // Clean up temporary div after some time
    setTimeout(() => tempReport.remove(), 2500);
};
window.returnSale = (id) => DashboardManager.returnSale(id);

// Used Devices
window.renderUsedDevices = () => UsedDeviceManager.render();
window.saveUsedDevice = () => UsedDeviceManager.saveUsedDevice();

// Repairs & Managers
window.RepairManager = RepairManager;
window.UsedDeviceManager = UsedDeviceManager;
window.ExpenseManager = ExpenseManager;
window.GlobalSearch = GlobalSearch;
window.POSManager = POSManager;
window.DashboardManager = DashboardManager;

// Initialize
App.init();
UIManager.switchTab('inventory'); // Default tab

// Quick Actions (Keyboard Shortcuts)
document.addEventListener('keydown', (e) => {
    // Alt + 1-6 for tab switching
    if (e.altKey && e.key >= '1' && e.key <= '6') {
        const tabs = ['inventory', 'pos', 'used-entries', 'repair-section', 'expenses-tab', 'dashboard'];
        const index = parseInt(e.key) - 1;
        if (tabs[index]) {
            e.preventDefault();
            window.switchTab(tabs[index]);
            Utils.showToast(`Switched to ${tabs[index].toUpperCase()}`, 'info');
        }
    }
    // Alt + F for Global Search focus
    if (e.altKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        const searchInput = document.getElementById('global-search');
        if (searchInput) searchInput.focus();
    }
});