import { products, renderProducts } from "./product-listing.js";
import { openModal } from "./utils.js";

export let compareList = [];

export function toggleCompare(productId) {
    const idx = compareList.indexOf(productId);
    if (idx > -1) {
        compareList.splice(idx, 1);
    } else {
        if (compareList.length >= 4) {
            alert('You can compare a maximum of 4 products.');
            return; // Prevent adding more than 4
        }
        compareList.push(productId);
    }
    updateCompareUI();
}

export function updateCompareUI() {
    const compareBar = document.getElementById('compareBar');
    const compareBtn = document.getElementById('compareBtn');
    const compareCountSpan = document.getElementById('compareCount');
    const compareSelectedCountSpan = document.getElementById('compareSelectedCount');

    const count = compareList.length;

    if (count > 0) {
        if (compareBar) compareBar.style.display = 'flex';
        if (compareBtn) {
            compareBtn.style.display = 'inline-block';
            compareBtn.textContent = `Compare (${count})`;
        }
        if (compareCountSpan) compareCountSpan.textContent = count;
        if (compareSelectedCountSpan) compareSelectedCountSpan.textContent = count;
    } else {
        if (compareBar) compareBar.style.display = 'none';
        if (compareBtn) compareBtn.style.display = 'none';
    }

    // Ensure checkboxes reflect the current compareList state
    document.querySelectorAll('.compare-checkbox').forEach(checkbox => {
        const productId = parseInt(checkbox.dataset.id, 10);
        checkbox.checked = compareList.includes(productId);
    });
}

export function clearCompare() {
    compareList.length = 0; // Clear the array
    updateCompareUI();
    renderProducts(); // Re-render to clear checkboxes
}

export function openCompareModal() {
    if (compareList.length < 2) {
        alert('Please select at least two products to compare.');
        return;
    }

    const productsToCompare = products.filter(p => compareList.includes(p.id));
    const compareTable = document.getElementById('compareTable');

    let html = '<table class="compare-table" style="width:100%;border-collapse:collapse;">';
    
    // Table Header (Product Names)
    html += '<thead><tr><th>Feature</th>';
    productsToCompare.forEach(p => html += `<th><img src="${p.images?.[0] || p.image}" alt="${p.name}" loading="lazy" decoding="async" style="width:60px;height:60px;object-fit:cover;border-radius:8px;margin-bottom:0.5rem;"><br><strong>${p.name}</strong></th>`);
    html += '</tr></thead>';

    // Table Body (Features)
    html += '<tbody>';
    const features = [
        { key: 'priceKES', label: 'Price (KES)', format: (val) => `KES ${Number(val).toLocaleString()}` },
        { key: 'rating', label: 'Rating', format: (val) => val ? `${val} ⭐` : 'N/A' },
        { key: 'category', label: 'Category' },
        { key: 'supplier', label: 'Supplier' },
        { key: 'stock', label: 'Stock', format: (val) => val > 0 ? `${val} units` : 'Out of Stock' },
        { key: 'description', label: 'Description' }
    ];

    features.forEach(feature => {
        html += `<tr><td style="font-weight:bold;">${feature.label}</td>`;
        productsToCompare.forEach(p => {
            let val = p[feature.key];
            if (feature.format) {
                val = feature.format(val);
            } else {
                val = val || 'N/A';
            }
            html += `<td>${val}</td>`;
        });
        html += '</tr>';
    });
    html += '</tbody></table>';

    if (compareTable) compareTable.innerHTML = html;
    openModal('compareModal');
}
