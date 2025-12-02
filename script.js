// --- FIREBASE IMPORTS ---
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js";
import { getDatabase, ref, set, onValue } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-database.js";

// ======================================================
// 👇 FIREBASE CONFIG 👇
// ======================================================
const firebaseConfig = {
    apiKey: "AIzaSyAB3IU6ctQn6h8i7xUN8CfylfT6luzy5Zg",
    authDomain: "societymanager-4ab3f.firebaseapp.com",
    databaseURL: "https://societymanager-4ab3f-default-rtdb.firebaseio.com",
    projectId: "societymanager-4ab3f",
    storageBucket: "societymanager-4ab3f.firebasestorage.app",
    messagingSenderId: "64453394708",
    appId: "1:64453394708:web:2ab98eac8d5c26bfc3c201",
    measurementId: "G-MX391NRW0M"
};

// Initialize Firebase
const firebaseApp = initializeApp(firebaseConfig);
const db = getDatabase(firebaseApp);

const app = {
    config: { MONTHLY_FEE: 700, START_DATE: new Date('2025-01-01') },
    data: { users: [], income: [] },
    currentUser: null,
    temp: { userId: null, otp: null },
    resOtp: null,

    init() {
        const dbRef = ref(db, 'societyData');
        onValue(dbRef, (snapshot) => {
            const val = snapshot.val();
            if (val) {
                this.data = val;
                // Arrays safety check
                if (!this.data.income) this.data.income = [];
                else if (typeof this.data.income === 'object') this.data.income = Object.values(this.data.income);
                
                if (!this.data.users) this.data.users = [];
                else if (typeof this.data.users === 'object') this.data.users = Object.values(this.data.users);
            } else {
                this.seedDatabase(); 
            }

            // 👇 AUTO-LOGIN LOGIC 👇
            const savedUser = localStorage.getItem('society_user_id');
            if (savedUser && !this.currentUser) {
                const found = this.data.users.find(u => u.id === savedUser);
                if (found) {
                    this.currentUser = found;
                }
            }

            // Loading screen removal
            setTimeout(() => {
                const loader = document.getElementById('loading-screen');
                if(loader) loader.classList.add('hidden');
                
                // UI Refresh AFTER loading is done
                if(this.currentUser) {
                    this.refreshUI();
                } else {
                    document.getElementById('auth-screen').classList.remove('hidden');
                    document.getElementById('admin-dashboard').classList.add('hidden');
                    document.getElementById('resident-dashboard').classList.add('hidden');
                }
            }, 500);
        });
    },

    seedDatabase() {
        this.data.users = []; this.data.income = [];
        this.data.users.push({ id: 'admin', pass: 'admin', role: 'admin' });
        const ranges = [{ start: 38, end: 54 }, { start: 84, end: 101 }];
        const blocks = ['a', 'b', 'c', 'd'];
        ranges.forEach(range => {
            for (let num = range.start; num <= range.end; num++) {
                blocks.forEach(blk => {
                    let hid = `${num}${blk}`;
                    let uniquePass = "pass" + hid;
                    this.data.users.push({ 
                        id: hid, pass: uniquePass, role: 'resident', 
                        houseId: hid, owner: `Owner ${hid.toUpperCase()}` 
                    });
                });
            }
        });
        this.save();
    },
    
    save() {
        set(ref(db, 'societyData'), this.data)
            .then(() => console.log("Saved"))
            .catch((e) => alert("Database Error: " + e));
    },

    refreshUI() {
        if (!this.currentUser) return;

        // Hide Login Screen
        document.getElementById('auth-screen').classList.add('hidden');

        if(this.currentUser.role === 'admin') {
            document.getElementById('admin-dashboard').classList.remove('hidden');
            if(!document.getElementById('admin-content').innerHTML) this.renderAdminView('houses');
        } else {
            document.getElementById('resident-dashboard').classList.remove('hidden');
            this.renderResidentView('dashboard');
        }
    },

    // 🟢 Helper: Convert Image to Base64
    toBase64(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.readAsDataURL(file);
            reader.onload = () => resolve(reader.result);
            reader.onerror = error => reject(error);
        });
    },

    togglePass() { const x = document.getElementById("login-pass"); x.type = x.type === "password" ? "text" : "password"; },
    
    toggleForgot(show) {
        document.getElementById('login-form').classList.toggle('hidden', show);
        document.getElementById('forgot-form').classList.toggle('hidden', !show);
        if(show) {
            document.getElementById('f-step-1').classList.remove('hidden');
            document.getElementById('f-step-2').classList.add('hidden');
            document.getElementById('f-step-3').classList.add('hidden');
        }
    },

    // --- AUTH ---
    handleLogin(e) {
        e.preventDefault();
        const uid = document.getElementById('login-id').value.toLowerCase().trim();
        const pass = document.getElementById('login-pass').value;
        
        if (!this.data.users || this.data.users.length === 0) return alert("Please wait, loading data...");

        const user = this.data.users.find(u => u.id === uid);
        if (!user) { alert('User Not Found!'); return; }
        if (user.pass !== pass) { alert('Wrong Password!'); return; }

        this.currentUser = user;
        localStorage.setItem('society_user_id', user.id); // Save Session

        this.refreshUI();
    },

    logout() { 
        this.currentUser = null;
        localStorage.removeItem('society_user_id'); // Clear Session
        location.reload(); 
    },

    calculateStatus(hid) {
        if(!this.config) this.config = { MONTHLY_FEE: 700, START_DATE: new Date('2025-01-01') };
        const now = new Date();
        let m = (now.getFullYear() - this.config.START_DATE.getFullYear()) * 12;
        m -= this.config.START_DATE.getMonth(); m += now.getMonth() + 1;
        if (m < 1) m = 1;
        const exp = m * this.config.MONTHLY_FEE;
        const payments = (this.data.income || []).filter(i => i.houseId === hid);
        const paid = payments.reduce((s,i)=>s+i.amount, 0);
        const bal = exp - paid;
        return { status: bal > 0 ? 'Due' : 'Clear', due: bal > 0 ? bal : 0, months: bal > 0 ? Math.ceil(bal/this.config.MONTHLY_FEE) : 0, total: paid };
    },
    toggleAllMonths() { const cb = document.querySelectorAll('input[name="month_chk"]'); const all = Array.from(cb).every(c => c.checked); cb.forEach(c => c.checked = !all); },

    // --- ADMIN VIEWS ---
    renderAdminView(view, houseId) {
        const c = document.getElementById('admin-content');
        
        if (view === 'settings') {
            c.innerHTML = `
                <div class="max-w-xl mx-auto bg-white p-8 rounded shadow mt-10">
                    <h2 class="text-xl font-bold mb-4">Reset Resident Password</h2>
                    <form onsubmit="app.adminResetPass(event)">
                        <input name="tid" class="w-full border p-2 mb-2 rounded" placeholder="House ID (e.g. 38a)" required>
                        <input name="np" class="w-full border p-2 mb-2 rounded" placeholder="New Password" required>
                        <button class="w-full bg-yellow-500 text-white p-2 rounded font-bold">Reset Password</button>
                    </form>
                </div>`;
        } else if (view === 'houses') {
            const sorted = this.data.users.filter(u=>u.role==='resident').sort((a,b)=>a.houseId.localeCompare(b.houseId,undefined,{numeric:true}));
            const grid = sorted.map(h => {
                const s = this.calculateStatus(h.houseId);
                const clr = s.status==='Due' ? 'border-red-500 bg-red-50' : 'border-green-500 bg-green-50';
                const txt = s.status==='Due' ? `<span class="text-red-600 font-bold">Rs. ${s.due} Due</span>` : '<span class="text-green-600 font-bold">All Clear</span>';
                return `<div onclick="app.renderAdminView('houseDetail','${h.houseId}')" class="cursor-pointer border-l-4 ${clr} p-3 rounded shadow relative group hover:bg-white transition"><div class="font-bold text-lg">${h.houseId.toUpperCase()}</div><div class="text-xs mb-1">${txt}</div><div class="text-[10px] text-gray-400">Pass: ${h.pass}</div></div>`;
            }).join('');
            c.innerHTML = `<div class="mb-4"><input placeholder="Search House ID..." onkeyup="app.filterGrid(this.value)" class="border p-2 w-full rounded shadow-inner"></div><div id="grid" class="grid grid-cols-2 md:grid-cols-5 gap-3">${grid}</div>`;
        } else if (view === 'houseDetail') {
            const h = this.data.users.find(u=>u.houseId===houseId);
            const hist = (this.data.income || []).filter(i=>i.houseId===houseId).sort((a,b)=>b.id - a.id);
            const s = this.calculateStatus(houseId);
            
            c.innerHTML = `
                <button onclick="app.renderAdminView('houses')" class="mb-4 text-blue-600 font-bold flex items-center gap-2"><i class="fas fa-arrow-left"></i> Back to List</button>
                <div class="grid md:grid-cols-2 gap-6">
                    <div class="bg-white p-6 rounded shadow border-t-4 ${s.status==='Due'?'border-red-500':'border-green-500'}">
                        <h2 class="text-3xl font-bold">${h.houseId.toUpperCase()}</h2>
                        <div class="mt-4 text-lg">Status: <b>${s.status}</b></div>
                        <div>Total Paid: Rs. ${s.total}</div>
                        ${s.status==='Due'?`<div class="text-red-600 font-bold mt-2">Pending: Rs. ${s.due} (${s.months} Months)</div>`:''}
                    </div>
                    <div class="bg-white p-6 rounded shadow">
                        <h3 class="font-bold mb-2">Add Payment</h3>
                        <form onsubmit="app.addVoucher(event, '${h.houseId}')">
                            <div class="mb-2"><input type="date" name="date" class="w-full border p-2 rounded"></div>
                            <div class="mb-2"><select id="pay-year" class="w-full border p-2 rounded"><option value="2024">2024</option><option value="2025" selected>2025</option><option value="2026">2026</option></select></div>
                            <div class="mb-2"><button type="button" onclick="app.toggleAllMonths()" class="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded w-full">Select All</button></div>
                            <div class="grid grid-cols-3 gap-2 mb-2 text-xs">${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].map(m=>`<label><input type="checkbox" name="month_chk" value="${m}"> ${m}</label>`).join('')}</div>
                            <input type="number" name="amt" class="w-full border p-2 rounded mb-2" placeholder="Amount" required>
                            <input type="file" id="v-img" class="mb-2 text-xs w-full" accept="image/*">
                            <button class="w-full bg-green-600 text-white py-2 rounded font-bold hover:bg-green-700">Save Record</button>
                        </form>
                    </div>
                </div>
                <div class="mt-6 bg-white p-6 rounded shadow">
                    <h3 class="font-bold mb-4">Payment History</h3>
                    ${hist.map(t=>`
                        <div class="border-b py-2 flex justify-between items-center">
                            <span>${t.date} <span class="text-xs text-gray-500">(${t.months})</span></span> 
                            <span class="font-bold flex items-center gap-2">
                                Rs. ${t.amount} 
                                ${t.imgData ? `
                                    <div class="img-trigger relative">
                                        <i class="fas fa-image text-blue-500 text-lg cursor-pointer"></i>
                                        <div class="hover-preview">
                                            <img src="${t.imgData}" class="w-full h-auto rounded border">
                                        </div>
                                    </div>
                                ` : ''} 
                                <button onclick="app.delTx(${t.id},'${h.houseId}')" class="text-red-500 ml-2 text-sm hover:text-red-700"><i class="fas fa-trash"></i></button>
                            </span>
                        </div>`).join('')}
                </div>`;
        }
    },

    // --- RESIDENT VIEWS ---
    renderResidentView(view) {
        try {
            const c = document.getElementById('resident-content');
            // 👇 CORRECTED LINE (Isi wajah se error aa raha tha) 👇
            const u = this.currentUser; 
            
            // Safety Check
            if(!u || (!u.houseId && u.role !== 'admin')) { 
                console.error("User data missing");
                alert("Session expired. Please login again.");
                this.logout();
                return; 
            }
            
            const displayId = u.houseId ? u.houseId.toUpperCase() : u.id.toUpperCase();
            const navTitle = document.getElementById('res-nav-title');
            if(navTitle) navTitle.innerText = displayId;

            if (view === 'dashboard') {
                const s = this.calculateStatus(u.houseId || u.id);
                const hist = (this.data.income || []).filter(i=>i.houseId===(u.houseId || u.id)).sort((a,b)=>b.id - a.id);
                
                c.innerHTML = `
                    <div class="grid grid-cols-2 gap-4 mb-6">
                        <div class="bg-white p-4 rounded shadow border-l-4 border-blue-500">
                            <div class="text-sm text-gray-500">Total Paid</div>
                            <div class="text-2xl font-bold">Rs. ${s.total}</div>
                        </div>
                        <div class="bg-white p-4 rounded shadow border-l-4 ${s.status==='Due'?'border-red-500':'border-green-500'}">
                            <div class="text-sm text-gray-500">Dues</div>
                            <div class="text-2xl font-bold ${s.status==='Due'?'text-red-600':'text-green-600'}">Rs. ${s.due}</div>
                        </div>
                    </div>
                    <div class="bg-white p-4 rounded shadow">
                        <h3 class="font-bold mb-2">Payment History</h3>
                        ${hist.length ? hist.map(t => `
                            <div class="border-b py-2 flex justify-between text-sm items-center">
                                <span>${t.date} <br><span class="text-xs text-gray-400">${t.months}</span></span> 
                                <div class="flex items-center gap-2">
                                    <span class="font-bold text-green-600">Rs. ${t.amount}</span>
                                    ${t.imgData ? `
                                        <div class="img-trigger relative">
                                            <i class="fas fa-image text-blue-500 text-lg cursor-pointer"></i>
                                            <div class="hover-preview" style="right:0; bottom: 100%;">
                                                <img src="${t.imgData}" class="w-full h-auto rounded border">
                                            </div>
                                        </div>
                                    ` : ''} 
                                </div>
                            </div>`).join('') : '<p class="text-gray-500 text-center py-4">No records found.</p>'}
                    </div>`;
            } 
            else if (view === 'settings') {
                c.innerHTML = `
                    <div class="max-w-md mx-auto mt-10 bg-white p-8 rounded shadow border-t-4 border-blue-600">
                        <h2 class="text-2xl font-bold mb-6 text-center">Change Password</h2>
                        <div id="rs-step-1">
                            <p class="text-sm text-gray-600 mb-4 text-center">We will generate a temporary OTP to verify it's you.</p>
                            <button onclick="app.resSendOTP()" class="w-full bg-blue-600 text-white py-2 rounded font-bold hover:bg-blue-700">Generate OTP</button>
                        </div>
                        <div id="rs-step-2" class="hidden">
                            <p class="text-green-600 text-sm mb-2 text-center font-bold">OTP Sent to Alert Box!</p>
                            <input type="number" id="rs-otp" class="w-full border p-2 rounded mb-4" placeholder="Enter OTP Code">
                            <button onclick="app.resVerifyOTP()" class="w-full bg-green-600 text-white py-2 rounded font-bold">Verify OTP</button>
                        </div>
                        <div id="rs-step-3" class="hidden">
                            <label class="block text-sm font-bold mb-1">New Password</label>
                            <input type="text" id="rs-newpass" class="w-full border p-2 rounded mb-4" placeholder="Type new password">
                            <button onclick="app.resUpdatePass()" class="w-full bg-purple-600 text-white py-2 rounded font-bold">Update Password</button>
                        </div>
                    </div>`;
            } 
            else if (view === 'about') {
                c.innerHTML = `
                    <div class="max-w-6xl mx-auto mt-6 text-center">
                        <h2 class="text-3xl font-bold mb-8">Society Committee</h2>
                        <div class="flex flex-wrap justify-center gap-6">
                            <div class="member-card border-t-4 border-blue-800">
                                <img src="chairman.jpeg" class="member-img border-blue-800" onerror="this.src='https://via.placeholder.com/150'">
                                <h3 class="text-xl font-bold mt-2">Chairman</h3>
                                <p class="text-gray-600">Mr. NOVROZ ISLAMUUDIN</p>
                            </div>
                            <div class="member-card border-t-4 border-blue-600">
                                <img src="ikhlaq.jpeg" class="member-img border-blue-600" onerror="this.src='https://via.placeholder.com/150'">
                                <h3 class="text-xl font-bold mt-2">Vice Chairman</h3>
                                <p class="text-gray-600">Mr. IKHLAQ TAJIK</p>
                            </div>
                            <div class="member-card border-t-4 border-green-600">
                                <img src="https://via.placeholder.com/150" class="member-img border-green-600">
                                <h3 class="text-xl font-bold mt-2">Secretary</h3>
                                <p class="text-gray-600">Mr. HUSSIAN</p>
                            </div>
                             <div class="member-card border-t-4 border-yellow-500">
                                <img src="shakeel.jpeg" class="member-img border-yellow-500" onerror="this.src='https://via.placeholder.com/150'">
                                <h3 class="text-xl font-bold mt-2">Finance</h3>
                                <p class="text-gray-600">Mr. SHAKEEL AHMED</p>
                            </div>
                        </div>
                    </div>`;
            }
        } catch(err) {
            console.error(err);
            alert("Error rendering view: " + err.message);
        }
    },

    // --- ACTIONS ---
    adminResetPass(e) {
        e.preventDefault(); const tid=e.target.tid.value.toLowerCase().trim(), np=e.target.np.value.trim();
        const idx=this.data.users.findIndex(u=>u.id===tid);
        if(idx!==-1){this.data.users[idx].pass=np;this.save();alert("Reset Success!");e.target.reset();}else alert("ID not found");
    },
    resSendOTP() { this.resOtp=Math.floor(1000+Math.random()*9000); alert("Your Security OTP: "+this.resOtp); document.getElementById('rs-step-1').classList.add('hidden'); document.getElementById('rs-step-2').classList.remove('hidden'); },
    resVerifyOTP() { if(parseInt(document.getElementById('rs-otp').value)===this.resOtp){document.getElementById('rs-step-2').classList.add('hidden');document.getElementById('rs-step-3').classList.remove('hidden');}else alert("Invalid OTP Code"); },
    resUpdatePass() { 
        const np=document.getElementById('rs-newpass').value.trim(); if(np.length<1)return alert("Password too short");
        // 👇 CORRECTED LINE (yahan bhi ghalti thi) 👇
        const idx=this.data.users.findIndex(u=>u.id===this.currentUser.id);
        if(idx!==-1){this.data.users[idx].pass=np;this.currentUser.pass=np;this.save();alert("Password Updated Successfully!"); this.renderResidentView('dashboard');}
    },
    
    async addVoucher(e, hid) {
        e.preventDefault(); 
        const f=e.target, dt=f.date.value||new Date().toISOString().split('T')[0], amt=parseInt(f.amt.value);
        const yr=document.getElementById('pay-year').value, ms=Array.from(document.querySelectorAll('input[name="month_chk"]:checked')).map(c=>c.value);
        
        if(!ms.length) return alert("Select at least one month");
        
        const file = document.getElementById('v-img').files[0];
        let imgBase64 = null;

        if (file) {
            try {
                imgBase64 = await this.toBase64(file);
            } catch (err) {
                alert("Image Error: " + err.message);
                return;
            }
        }

        this.data.income.unshift({
            id: Date.now(), 
            date: dt, 
            houseId: hid, 
            amount: amt, 
            months: ms.join(', ')+' '+yr, 
            imgData: imgBase64
        });

        this.save(); 
        alert("Payment & Image Saved!"); 
        this.renderAdminView('houseDetail', hid);
    },

    delTx(id, hid) { if(confirm("Delete this record permanently?")){this.data.income=this.data.income.filter(t=>t.id!==id);this.save();this.renderAdminView('houseDetail',hid);} },
    filterGrid(q) { const t=q.toLowerCase(); document.querySelectorAll('#grid>div').forEach(d=>d.style.display=d.innerText.toLowerCase().includes(t)?'block':'none'); },

    // Forgot Password Logic
    sendOTP() {
        const uid = document.getElementById('f-id').value.toLowerCase().trim();
        const user = this.data.users.find(u => u.id === uid);
        if(!user) return alert("User ID not found");
        this.temp.userId = uid; this.temp.otp = Math.floor(1000+Math.random()*9000);
        alert(`OTP: ${this.temp.otp}`);
        document.getElementById('f-step-1').classList.add('hidden');
        document.getElementById('f-step-2').classList.remove('hidden');
    },
    verifyOTP() {
        if(parseInt(document.getElementById('f-otp').value) === this.temp.otp) {
            document.getElementById('f-step-2').classList.add('hidden');
            document.getElementById('f-step-3').classList.remove('hidden');
        } else alert("Invalid Code");
    },
    resetPassword() { 
        const p = document.getElementById('f-new-pass').value.trim(); if(p.length<1) return alert("Enter password"); 
        const idx = this.data.users.findIndex(u=>u.id===this.temp.userId); 
        if(idx!==-1) { this.data.users[idx].pass=p; this.save(); alert("Password Changed!"); this.toggleForgot(false); }
    }
};

window.app = app;
window.onload = () => app.init();