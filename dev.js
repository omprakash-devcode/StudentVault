
// 1. DATABASE SETUP USING INDEXEDDB


const DB_NAME = "StudentVaultDB";
const STORE_NAME = "documents";

let db;
let documents = [];
let editingId = null;
let currentView = "all";

const form = document.getElementById("documentForm");
const documentList = document.getElementById("documentList");
const deadlineList = document.getElementById("deadlineList");

const nameInput = document.getElementById("documentName");
const categoryInput = document.getElementById("category");
const deadlineInput = document.getElementById("deadline");
const fileInput = document.getElementById("documentFile");
const descriptionInput = document.getElementById("description");

const searchInput = document.getElementById("searchInput");
const filterCategory = document.getElementById("filterCategory");
const sortDocuments = document.getElementById("sortDocuments");

const saveBtn = document.getElementById("saveBtn");
const cancelEditBtn = document.getElementById("cancelEditBtn");
const formHeading = document.getElementById("formHeading");

// Open IndexedDB database
function openDatabase() {
    return new Promise((resolve, reject) => {

        const request = indexedDB.open(DB_NAME, 1);

        request.onupgradeneeded = function (event) {
            const database = event.target.result;

            if (!database.objectStoreNames.contains(STORE_NAME)) {
                database.createObjectStore(STORE_NAME, {
                    keyPath: "id"
                });
            }
        };

        request.onsuccess = function (event) {
            db = event.target.result;
            resolve(db);
        };

        request.onerror = function () {
            reject(request.error);
        };
    });
}



// 2. DATABASE HELPER FUNCTIONS


function getAllDocuments() {
    return new Promise((resolve, reject) => {

        const transaction = db.transaction(STORE_NAME, "readonly");
        const store = transaction.objectStore(STORE_NAME);

        const request = store.getAll();

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}


function saveDocument(record) {
    return new Promise((resolve, reject) => {

        const transaction = db.transaction(STORE_NAME, "readwrite");
        const store = transaction.objectStore(STORE_NAME);

        const request = store.put(record);

        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    });
}


function deleteDocumentFromDB(id) {
    return new Promise((resolve, reject) => {

        const transaction = db.transaction(STORE_NAME, "readwrite");
        const store = transaction.objectStore(STORE_NAME);

        const request = store.delete(id);

        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    });
}



// 3. LOAD DOCUMENTS


async function loadDocuments() {
    try {
        documents = await getAllDocuments();

        renderAll();

    } catch (error) {
        console.error(error);
        alert("Unable to load documents.");
    }
}



// 4. ADD OR UPDATE DOCUMENT


form.addEventListener("submit", async function (event) {

    event.preventDefault();

    const name = nameInput.value.trim();
    const category = categoryInput.value;
    const deadline = deadlineInput.value;
    const description = descriptionInput.value.trim();

    const file = fileInput.files[0];

    if (!name || !category) {
        alert("Please enter all required details.");
        return;
    }

    if (file && file.size > 10 * 1024 * 1024) {
        alert("File size must be less than 10 MB.");
        return;
    }

    if (file && ![
        "application/pdf",
        "image/jpeg",
        "image/png",
        "image/webp"
    ].includes(file.type)) {
        alert("Please upload a PDF, JPG, PNG or WEBP file.");
        return;
    }

    if (!editingId && !file) {
        alert("Please select a document to upload.");
        return;
    }

    try {
        let existingDocument = null;

        if (editingId) {
            existingDocument = documents.find(
                item => item.id === editingId
            );
        }

        const record = {
            id: editingId || (
                crypto.randomUUID
                    ? crypto.randomUUID()
                    : Date.now().toString()
            ),

            name: name,
            category: category,
            deadline: deadline,
            description: description,

            file: file || existingDocument?.file || null,

            fileName: file
                ? file.name
                : existingDocument?.fileName || "",

            fileType: file
                ? file.type
                : existingDocument?.fileType || "",

            favorite: existingDocument?.favorite || false,

            createdAt: existingDocument?.createdAt || new Date().toISOString(),

            updatedAt: new Date().toISOString()
        };

        await saveDocument(record);

        alert(
            editingId
                ? "Document updated successfully!"
                : "Document added successfully!"
        );

        resetForm();
        await loadDocuments();

    } catch (error) {
        console.error(error);
        alert("Unable to save document. Your browser storage may be full.");
    }
});



// 5. DISPLAY DOCUMENTS


function createElement(tag, className, text) {

    const element = document.createElement(tag);

    if (className) {
        element.className = className;
    }

    if (text !== undefined) {
        element.textContent = text;
    }

    return element;
}


function renderDocuments() {

    documentList.innerHTML = "";

    let filteredDocuments = [...documents];

    // Search by name or description
    const searchValue = searchInput.value.toLowerCase().trim();

    if (searchValue) {
        filteredDocuments = filteredDocuments.filter(item =>
            item.name.toLowerCase().includes(searchValue) ||
            item.description.toLowerCase().includes(searchValue) ||
            item.category.toLowerCase().includes(searchValue)
        );
    }

    // Category filter
    if (filterCategory.value !== "All") {
        filteredDocuments = filteredDocuments.filter(item =>
            item.category === filterCategory.value
        );
    }

    // Favorites filter
    if (currentView === "favorites") {
        filteredDocuments = filteredDocuments.filter(
            item => item.favorite
        );
    }

    // Upcoming deadline filter
    if (currentView === "expiring") {
        filteredDocuments = filteredDocuments.filter(item => {
            if (!item.deadline) return false;

            const days = getDaysRemaining(item.deadline);

            return days >= 0 && days <= 30;
        });
    }

    // Sorting
    if (sortDocuments.value === "newest") {
        filteredDocuments.sort((a, b) =>
            new Date(b.createdAt) - new Date(a.createdAt)
        );
    }

    if (sortDocuments.value === "oldest") {
        filteredDocuments.sort((a, b) =>
            new Date(a.createdAt) - new Date(b.createdAt)
        );
    }

    if (sortDocuments.value === "name") {
        filteredDocuments.sort((a, b) =>
            a.name.localeCompare(b.name)
        );
    }

    if (sortDocuments.value === "deadline") {
        filteredDocuments.sort((a, b) =>
            (a.deadline || "9999-12-31").localeCompare(
                b.deadline || "9999-12-31"
            )
        );
    }

    if (filteredDocuments.length === 0) {
        documentList.appendChild(
            createElement(
                "p",
                "empty-message",
                "No documents found. Try adding a document!"
            )
        );

        return;
    }

    filteredDocuments.forEach(item => {

        const card = createElement("div", "document-card");

        const icon = createElement(
            "div",
            "document-icon",
            item.fileType === "application/pdf" ? "📕" : "🖼️"
        );

        const title = createElement("h3", "", item.name);

        const category = createElement(
            "span",
            "document-category",
            item.category
        );

        const description = createElement(
            "p",
            "",
            item.description || "No description provided."
        );

        const fileName = createElement(
            "p",
            "",
            "File: " + (item.fileName || "No file")
        );

        const deadlineText = createElement(
            "p",
            "",
            item.deadline
                ? "Deadline: " + formatDate(item.deadline)
                : "No deadline added"
        );

        const actions = createElement("div", "document-actions");

        const viewButton = createElement(
            "button",
            "action-btn view-btn",
            "Preview"
        );

        viewButton.type = "button";
        viewButton.addEventListener("click", () => previewDocument(item));

        const editButton = createElement(
            "button",
            "action-btn edit-btn",
            "Edit"
        );

        editButton.type = "button";
        editButton.addEventListener("click", () => editDocument(item.id));

        const favoriteButton = createElement(
            "button",
            "action-btn favorite-btn",
            item.favorite ? "★ Saved" : "☆ Favorite"
        );

        favoriteButton.type = "button";
        favoriteButton.addEventListener(
            "click",
            () => toggleFavorite(item.id)
        );

        const deleteButton = createElement(
            "button",
            "action-btn delete-btn",
            "Delete"
        );

        deleteButton.type = "button";
        deleteButton.addEventListener(
            "click",
            () => deleteDocument(item.id)
        );

        actions.append(
            viewButton,
            editButton,
            favoriteButton,
            deleteButton
        );

        card.append(
            icon,
            title,
            category,
            description,
            fileName,
            deadlineText,
            actions
        );

        documentList.appendChild(card);
    });
}



// 6. EDIT DOCUMENT


function editDocument(id) {

    const item = documents.find(doc => doc.id === id);

    if (!item) return;

    editingId = id;

    nameInput.value = item.name;
    categoryInput.value = item.category;
    deadlineInput.value = item.deadline;
    descriptionInput.value = item.description;

    fileInput.required = false;

    document.getElementById("fileHelp").textContent =
        "Leave empty to keep the existing file, or select a replacement.";

    formHeading.textContent = "Edit Document";

    saveBtn.textContent = "Update Document";

    cancelEditBtn.hidden = false;

    document.getElementById("documentFormSection").scrollIntoView({
        behavior: "smooth"
    });
}



// 7. RESET FORM


function resetForm() {

    form.reset();

    editingId = null;

    formHeading.textContent = "Add New Document";

    saveBtn.textContent = "Save Document";

    cancelEditBtn.hidden = true;

    fileInput.required = true;

    document.getElementById("fileHelp").textContent =
        "PDF, JPG, PNG or WEBP. Maximum 10 MB.";
}

cancelEditBtn.addEventListener("click", resetForm);



// 8. DELETE DOCUMENT


async function deleteDocument(id) {

    const confirmDelete = confirm(
        "Are you sure you want to delete this document?"
    );

    if (!confirmDelete) return;

    try {
        await deleteDocumentFromDB(id);

        if (editingId === id) {
            resetForm();
        }

        await loadDocuments();

    } catch (error) {
        console.error(error);
        alert("Unable to delete document.");
    }
}



// 9. FAVORITE DOCUMENT


async function toggleFavorite(id) {

    const item = documents.find(doc => doc.id === id);

    if (!item) return;

    item.favorite = !item.favorite;

    try {
        await saveDocument(item);
        await loadDocuments();

    } catch (error) {
        console.error(error);
        alert("Unable to update favorite.");
    }
}



// 10. PREVIEW DOCUMENT


function previewDocument(item) {

    if (!item.file) {
        alert("No uploaded file found.");
        return;
    }

    const url = URL.createObjectURL(item.file);

    const previewWindow = window.open(url, "_blank");

    if (!previewWindow) {
        URL.revokeObjectURL(url);
        alert("Please allow pop-ups to preview your document.");
        return;
    }

    setTimeout(() => {
        URL.revokeObjectURL(url);
    }, 60000);
}



// 11. DEADLINE CALCULATIONS


function getDaysRemaining(dateString) {

    const today = new Date();

    today.setHours(0, 0, 0, 0);

    const deadline = new Date(dateString + "T00:00:00");

    return Math.ceil(
        (deadline - today) / (1000 * 60 * 60 * 24)
    );
}


function formatDate(dateString) {

    return new Date(dateString + "T00:00:00").toLocaleDateString(
        "en-IN",
        {
            day: "numeric",
            month: "short",
            year: "numeric"
        }
    );
}



// 12. RENDER DEADLINE LIST


function renderDeadlines() {

    deadlineList.innerHTML = "";

    const upcoming = documents
        .filter(item => item.deadline)
        .sort((a, b) => a.deadline.localeCompare(b.deadline));

    if (upcoming.length === 0) {

        deadlineList.appendChild(
            createElement(
                "p",
                "empty-message",
                "No deadlines added yet."
            )
        );

        return;
    }

    upcoming.forEach(item => {

        const days = getDaysRemaining(item.deadline);

        const deadlineItem = createElement(
            "div",
            "deadline-item"
        );

        const info = createElement("div");

        const title = createElement("h3", "", item.name);

        const date = createElement(
            "p",
            "",
            formatDate(item.deadline)
        );

        info.append(title, date);

        const status = createElement("div", "deadline-status");

        if (days < 0) {
            status.textContent = Math.abs(days) + " days overdue";
            status.classList.add("overdue");
        } else if (days === 0) {
            status.textContent = "Due today";
            status.classList.add("due-soon");
        } else if (days <= 7) {
            status.textContent = days + " days left";
            status.classList.add("due-soon");
        } else {
            status.textContent = days + " days left";
            status.classList.add("safe");
        }

        deadlineItem.append(info, status);

        deadlineList.appendChild(deadlineItem);
    });
}



// 13. UPDATE DASHBOARD STATISTICS


function renderStatistics() {

    document.getElementById("totalDocuments").textContent =
        documents.length;

    document.getElementById("totalCertificates").textContent =
        documents.filter(item =>
            item.category === "Certificate"
        ).length;

    document.getElementById("totalFavorites").textContent =
        documents.filter(item => item.favorite).length;

    const upcomingCount = documents.filter(item => {

        if (!item.deadline) return false;

        const days = getDaysRemaining(item.deadline);

        return days >= 0 && days <= 30;

    }).length;

    document.getElementById("upcomingDeadlines").textContent =
        upcomingCount;
}



// 14. RENDER EVERYTHING


function renderAll() {

    renderStatistics();

    renderDocuments();

    renderDeadlines();
}



// 15. SEARCH AND FILTER EVENTS


searchInput.addEventListener("input", renderDocuments);

filterCategory.addEventListener("change", renderDocuments);

sortDocuments.addEventListener("change", renderDocuments);


// All / Favorites / Upcoming buttons
document.querySelectorAll(".filter-btn").forEach(button => {

    button.addEventListener("click", function () {

        document.querySelectorAll(".filter-btn").forEach(btn => {
            btn.classList.remove("active");
        });

        this.classList.add("active");

        currentView = this.dataset.view;

        renderDocuments();
    });
});



// 16. SCROLL TO ADD DOCUMENT FORM


document.getElementById("addDocumentShortcut")
    .addEventListener("click", function () {

        document.getElementById("documentFormSection")
            .scrollIntoView({
                behavior: "smooth"
            });
    });



// 17. START APPLICATION


async function initializeApp() {

    try {

        await openDatabase();

        await loadDocuments();

    } catch (error) {

        console.error(error);

        alert(
            "Could not open browser storage. Please use Live Server or another supported browser."
        );
    }
}

initializeApp();
