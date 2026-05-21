// ------------------- UTILS -------------------
const API_BASE = 'https://www.themealdb.com/api/json/v1/1';

function getStorage(key) {
    return JSON.parse(localStorage.getItem(key)) || [];
}
function setStorage(key, data) {
    localStorage.setItem(key, JSON.stringify(data));
}

// ------------------- GLOBAL VARIABLES -------------------
let favourites = getStorage('favourites');       // array of full recipe objects
let mealPlan = getStorage('mealPlan');           // { monday: {id, name}, ... }
let shoppingList = getStorage('shoppingList');   // array of {text, checked}
let recentViews = getStorage('recentViews');     // array of {idMeal, strMeal, strMealThumb}

// ------------------- TAB SWITCHING -------------------
document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(tc => tc.classList.remove('active'));
        e.target.classList.add('active');
        const tabId = e.target.dataset.tab;
        document.getElementById(tabId).classList.add('active');

        if (tabId === 'favourites') renderFavourites();
        if (tabId === 'planner') renderPlanner();
        if (tabId === 'shopping') renderShoppingList();
        if (tabId === 'recent') renderRecentViews();
    });
});

// ------------------- SEARCH TAB -------------------
const searchInput = document.getElementById('searchInput');
const cuisineSelect = document.getElementById('cuisineSelect');
const searchBtn = document.getElementById('searchBtn');
const searchResults = document.getElementById('searchResults');
const searchError = document.getElementById('searchError');
const searchLoading = document.getElementById('searchLoading');

searchBtn.addEventListener('click', handleSearch);
searchInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') handleSearch();
});

async function handleSearch() {
    const term = searchInput.value.trim();
    const cuisine = cuisineSelect.value;

    searchError.textContent = '';
    searchResults.innerHTML = '';

    // Validation: require at least term or cuisine
    if (!term && !cuisine) {
        searchError.textContent = 'Enter a search term or select a cuisine.';
        return;
    }
    // Allow letters, spaces and hyphens only
    if (term && !/^[a-zA-Z\s\-]+$/.test(term)) {
        searchError.textContent = 'Only letters, spaces and hyphens allowed.';
        return;
    }

    try {
        searchLoading.style.display = 'block';

        let meals = [];

        // ---------- CUISINE FILTER ----------
        if (cuisine) {
            const areaRes = await fetch(`${API_BASE}/filter.php?a=${cuisine}`);
            if (!areaRes.ok) throw new Error('Network error');
            const areaData = await areaRes.json();
            const areaMeals = areaData.meals || [];

            if (term) {
                const words = term.toLowerCase().split(/[\s\-]+/).filter(w => w.length > 0);
                meals = areaMeals.filter(m => {
                    const name = m.strMeal.toLowerCase();
                    return words.some(word => name.includes(word));
                });
            } else {
                meals = areaMeals;
            }
        }

        // ---------- NORMAL SEARCH (no cuisine or cuisine gave 0 results) ----------
        if (meals.length === 0 && term) {
    // 1. Try full term as ingredient
    let res = await fetch(`${API_BASE}/filter.php?i=${term}`);
    let data = await res.json();
    if (!data.meals) {
        res = await fetch(`${API_BASE}/search.php?s=${term}`);
        data = await res.json();
    }
    if (data.meals) {
        meals = data.meals;
    }
    // 3. If STILL nothing and term has multiple words...
    if (meals.length === 0 && term.includes(' ')) {
        // split...
    }
}
        if (meals.length === 0 && term) {
            // 1. Try full term as ingredient
            let res = await fetch(`${API_BASE}/filter.php?i=${term}`);
            if (!res.ok) throw new Error('Network error');
            let data = await res.json();

            // 2. If nothing, try full term as meal name
            if (!data.meals) {
                res = await fetch(`${API_BASE}/search.php?s=${term}`);
                if (!res.ok) throw new Error('Network error');
                data = await res.json();
            }

            if (data.meals) {
                meals = data.meals;
            }

            // 3. If STILL nothing and term has multiple words, try each word individually
            if (meals.length === 0 && term.includes(' ')) {
                const words = term.split(/\s+/).filter(w => w.length > 0);
                const mealPromises = words.map(word =>
                    fetch(`${API_BASE}/search.php?s=${word}`)
                        .then(res => res.json())
                        .then(data => data.meals || [])
                        .catch(() => [])
                );
                const results = await Promise.all(mealPromises);
                // Combine unique meals by idMeal
                const mealMap = new Map();
                results.flat().forEach(meal => {
                    if (!mealMap.has(meal.idMeal)) {
                        mealMap.set(meal.idMeal, meal);
                    }
                });
                meals = Array.from(mealMap.values());
            }
        }

        // ---------- FINAL CHECK ----------
        if (meals.length === 0) {
            searchResults.innerHTML = '<p class="empty-msg">No recipes found. Try different keywords or cuisine.</p>';
            return;
        }

        renderCards(meals, searchResults);

    } catch (error) {
        searchError.textContent = 'Failed to fetch recipes. Please try again.';
        console.error(error);
    } finally {
        searchLoading.style.display = 'none';
    }
}
// ------------------- RENDER CARDS -------------------
function renderCards(meals, container) {
    container.innerHTML = meals.map(meal => `
        <div class="card" data-id="${meal.idMeal}">
            <img src="${meal.strMealThumb}" alt="${meal.strMeal}">
            <div class="card-body">
                <h3>${meal.strMeal}</h3>
                <div class="card-actions">
                    <button class="fav-btn ${isFavourite(meal.idMeal) ? 'active' : ''}" data-favid="${meal.idMeal}">❤️</button>
                    <button class="plan-btn" data-planid="${meal.idMeal}" title="Add to meal plan">📅</button>
                </div>
            </div>
        </div>
    `).join('');

    container.querySelectorAll('.card').forEach(card => {
        card.addEventListener('click', (e) => {
            if (e.target.closest('button')) return;
            openRecipeModal(card.dataset.id);
        });
    });

    container.querySelectorAll('.fav-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleFavourite(btn.dataset.favid);
            btn.classList.toggle('active', isFavourite(btn.dataset.favid));
        });
    });

    container.querySelectorAll('.plan-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            addToMealPlanFromId(btn.dataset.planid);
        });
    });
}

// ------------------- FAVOURITES -------------------
function isFavourite(id) {
    return favourites.some(f => f.idMeal === id);
}

async function toggleFavourite(id) {
    if (isFavourite(id)) {
        favourites = favourites.filter(f => f.idMeal !== id);
    } else {
        try {
            const res = await fetch(`${API_BASE}/lookup.php?i=${id}`);
            const data = await res.json();
            if (data.meals && data.meals[0]) {
                favourites.push(data.meals[0]);
            }
        } catch (err) {
            console.error('Could not fetch full recipe');
            return;
        }
    }
    setStorage('favourites', favourites);
    if (document.getElementById('favourites').classList.contains('active')) renderFavourites();
}

function renderFavourites() {
    const container = document.getElementById('favResults');
    const emptyMsg = document.getElementById('favEmpty');
    if (favourites.length === 0) {
        container.innerHTML = '';
        emptyMsg.style.display = 'block';
        return;
    }
    emptyMsg.style.display = 'none';
    renderCards(favourites, container);
}

// ------------------- MEAL PLANNER -------------------
const daysOfWeek = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

function renderPlanner() {
    const container = document.getElementById('plannerDays');
    container.innerHTML = daysOfWeek.map(day => {
        const meal = mealPlan[day] || null;
        return `
            <div class="day-slot" data-day="${day}">
                <div class="day-name">${day.charAt(0).toUpperCase() + day.slice(1)}</div>
                ${meal ? `<div class="day-meal">${meal.strMeal}</div>
                          <button class="remove-plan" data-day="${day}">Remove</button>`
                       : `<button class="plan-btn pick-plan" data-day="${day}">➕ Add</button>`}
            </div>
        `;
    }).join('');

    container.querySelectorAll('.remove-plan').forEach(btn => {
        btn.addEventListener('click', () => {
            const day = btn.dataset.day;
            delete mealPlan[day];
            setStorage('mealPlan', mealPlan);
            renderPlanner();
        });
    });

    container.querySelectorAll('.pick-plan').forEach(btn => {
        btn.addEventListener('click', () => {
            const day = btn.dataset.day;
            if (favourites.length === 0) {
                alert('No favourites to add. Add some recipes to favourites first.');
                return;
            }
            const modal = document.getElementById('modalOverlay');
            const modalContent = document.getElementById('modalContent');
            const favList = favourites.map(f => `<button class="fav-pick" data-id="${f.idMeal}">${f.strMeal}</button>`).join('');
            modalContent.innerHTML = `<h2>Pick a recipe for ${day}</h2>${favList}<button class="close-modal">Cancel</button>`;
            modal.classList.add('active');
            modal.querySelectorAll('.fav-pick').forEach(btn => {
                btn.addEventListener('click', () => {
                    const id = btn.dataset.id;
                    const recipe = favourites.find(f => f.idMeal === id);
                    mealPlan[day] = { idMeal: recipe.idMeal, strMeal: recipe.strMeal };
                    setStorage('mealPlan', mealPlan);
                    renderPlanner();
                    closeModal();
                });
            });
            modal.querySelector('.close-modal').addEventListener('click', closeModal);
        });
    });
}

function addToMealPlanFromId(id) {
    const modal = document.getElementById('modalOverlay');
    const modalContent = document.getElementById('modalContent');
    modalContent.innerHTML = `
        <h2>Add to Meal Plan</h2>
        <p>Pick a day:</p>
        <div class="day-picker">
            ${daysOfWeek.map(d => `<button class="day-pick" data-day="${d}">${d}</button>`).join('')}
        </div>
        <button class="close-modal">Cancel</button>
    `;
    modal.classList.add('active');
    modal.querySelectorAll('.day-pick').forEach(btn => {
        btn.addEventListener('click', async () => {
            const day = btn.dataset.day;
            try {
                const res = await fetch(`${API_BASE}/lookup.php?i=${id}`);
                const data = await res.json();
                if (data.meals && data.meals[0]) {
                    mealPlan[day] = { idMeal: id, strMeal: data.meals[0].strMeal };
                    setStorage('mealPlan', mealPlan);
                    renderPlanner();
                }
            } catch (err) {
                alert('Could not add to plan.');
            }
            closeModal();
        });
    });
    modal.querySelector('.close-modal').addEventListener('click', closeModal);
}

// ------------------- SHOPPING LIST -------------------
const shopInput = document.getElementById('shopInput');
const addShopBtn = document.getElementById('addShopBtn');
const shopList = document.getElementById('shopList');
const shopError = document.getElementById('shopError');
const clearShopBtn = document.getElementById('clearShopBtn');

addShopBtn.addEventListener('click', addShoppingItem);
shopInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') addShoppingItem();
});
clearShopBtn.addEventListener('click', () => {
    shoppingList = [];
    setStorage('shoppingList', shoppingList);
    renderShoppingList();
});

function addShoppingItem() {
    const text = shopInput.value.trim();
    shopError.textContent = '';
    if (!text) {
        shopError.textContent = 'Item cannot be empty.';
        return;
    }
    if (shoppingList.some(item => item.text.toLowerCase() === text.toLowerCase())) {
        shopError.textContent = 'Item already in the list.';
        return;
    }
    shoppingList.push({ text, checked: false });
    setStorage('shoppingList', shoppingList);
    shopInput.value = '';
    renderShoppingList();
}

function renderShoppingList() {
    shopList.innerHTML = shoppingList.map((item, index) => `
        <li class="${item.checked ? 'checked' : ''}">
            <span>${item.text}</span>
            <div>
                <button class="toggle-check" data-index="${index}">${item.checked ? '↩️' : '✅'}</button>
                <button class="delete-item" data-index="${index}">🗑️</button>
            </div>
        </li>
    `).join('');

    shopList.querySelectorAll('.toggle-check').forEach(btn => {
        btn.addEventListener('click', () => {
            const idx = parseInt(btn.dataset.index);
            shoppingList[idx].checked = !shoppingList[idx].checked;
            setStorage('shoppingList', shoppingList);
            renderShoppingList();
        });
    });
    shopList.querySelectorAll('.delete-item').forEach(btn => {
        btn.addEventListener('click', () => {
            const idx = parseInt(btn.dataset.index);
            shoppingList.splice(idx, 1);
            setStorage('shoppingList', shoppingList);
            renderShoppingList();
        });
    });
}

function addIngredientsToShopping(ingredients) {
    ingredients.forEach(ing => {
        const text = ing.trim();
        if (text && !shoppingList.some(item => item.text.toLowerCase() === text.toLowerCase())) {
            shoppingList.push({ text, checked: false });
        }
    });
    setStorage('shoppingList', shoppingList);
    renderShoppingList();
}

// ------------------- RECENT VIEWS -------------------
function addRecentView(meal) {
    recentViews = recentViews.filter(r => r.idMeal !== meal.idMeal);
    recentViews.unshift({ idMeal: meal.idMeal, strMeal: meal.strMeal, strMealThumb: meal.strMealThumb });
    if (recentViews.length > 5) recentViews.pop();
    setStorage('recentViews', recentViews);
    if (document.getElementById('recent').classList.contains('active')) renderRecentViews();
}

function renderRecentViews() {
    const container = document.getElementById('recentResults');
    const emptyMsg = document.getElementById('recentEmpty');
    if (recentViews.length === 0) {
        container.innerHTML = '';
        emptyMsg.style.display = 'block';
        return;
    }
    emptyMsg.style.display = 'none';
    container.innerHTML = recentViews.map(r => `
        <div class="card" data-id="${r.idMeal}">
            <img src="${r.strMealThumb}" alt="${r.strMeal}">
            <div class="card-body"><h3>${r.strMeal}</h3></div>
        </div>
    `).join('');
    container.querySelectorAll('.card').forEach(card => {
        card.addEventListener('click', () => openRecipeModal(card.dataset.id));
    });
}

document.getElementById('clearRecentBtn').addEventListener('click', () => {
    recentViews = [];
    setStorage('recentViews', recentViews);
    renderRecentViews();
});

// ------------------- MODAL (Recipe Detail) -------------------
const modalOverlay = document.getElementById('modalOverlay');
const modalContent = document.getElementById('modalContent');

async function openRecipeModal(id) {
    try {
        modalContent.innerHTML = '<p>Loading...</p>';
        modalOverlay.classList.add('active');
        const res = await fetch(`${API_BASE}/lookup.php?i=${id}`);
        const data = await res.json();
        if (!data.meals || !data.meals[0]) {
            modalContent.innerHTML = '<p>Recipe not found.</p>';
            return;
        }
        const meal = data.meals[0];
        addRecentView(meal);
        displayRecipeDetails(meal);
    } catch (error) {
        modalContent.innerHTML = '<p>Error loading recipe.</p>';
    }
}

function displayRecipeDetails(meal) {
    const ingredients = [];
    for (let i = 1; i <= 20; i++) {
        const ingredient = meal[`strIngredient${i}`];
        const measure = meal[`strMeasure${i}`];
        if (ingredient && ingredient.trim()) {
            ingredients.push(`${measure ? measure.trim() + ' ' : ''}${ingredient.trim()}`);
        }
    }

    modalContent.innerHTML = `
        <button class="close-modal">✖</button>
        <img src="${meal.strMealThumb}" alt="${meal.strMeal}">
        <h2>${meal.strMeal}</h2>
        <p><strong>Category:</strong> ${meal.strCategory} | <strong>Area:</strong> ${meal.strArea}</p>
        <h4>Ingredients:</h4>
        <ul>${ingredients.map(i => `<li>${i}</li>`).join('')}</ul>
        <h4>Instructions:</h4>
        <p>${meal.strInstructions}</p>
        ${meal.strYoutube ? `<a href="${meal.strYoutube}" target="_blank">Watch on YouTube</a>` : ''}
        <br><br>
        <button class="add-to-shop" data-ingredients='${JSON.stringify(ingredients)}'>Add Ingredients to Shopping List</button>
        <button class="add-to-plan" data-id="${meal.idMeal}">Add to Meal Plan</button>
    `;

    modalContent.querySelector('.close-modal').addEventListener('click', closeModal);
    modalContent.querySelector('.add-to-shop').addEventListener('click', (e) => {
        const ings = JSON.parse(e.target.dataset.ingredients);
        addIngredientsToShopping(ings);
        alert('Ingredients added to shopping list!');
    });
    modalContent.querySelector('.add-to-plan').addEventListener('click', (e) => {
        addToMealPlanFromId(e.target.dataset.id);
        closeModal();
    });
}

function closeModal() {
    modalOverlay.classList.remove('active');
    modalContent.innerHTML = '';
}

modalOverlay.addEventListener('click', (e) => {
    if (e.target === modalOverlay) closeModal();
});

// ------------------- INITIAL LOAD -------------------
renderPlanner();
renderShoppingList();
renderRecentViews();
renderFavourites();