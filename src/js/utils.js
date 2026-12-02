export function openModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.style.display = 'flex';
}

export function closeModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.style.display = 'none';
}

export function openInfoModal(title, content) {
    const infoModalTitle = document.getElementById('infoModalTitle');
    const infoModalContent = document.getElementById('infoModalContent');
    if (infoModalTitle) infoModalTitle.textContent = title;
    if (infoModalContent) infoModalContent.innerHTML = content;
    openModal('infoModal');
}

// Card Validation (Luhn algorithm)
export function luhnCheck(cardNumber) {
    let sum = 0;
    let alt = false;
    for (let i = cardNumber.length - 1; i >= 0; i--) {
        let n = parseInt(cardNumber.charAt(i), 10);
        if (alt) {
            n *= 2;
            if (n > 9) n = (n % 10) + 1;
        }
        sum += n;
        alt = !alt;
    }
    return sum % 10 === 0;
}

export function validateCard(number, expiryMMYY, cvv) {
    if (!/^\d{16}$/.test(number)) return { valid: false, error: 'Card number must be 16 digits.' };
    if (!number.startsWith('4')) return { valid: false, error: 'Only Visa cards are accepted for now.' }; // Simplified for example
    if (!luhnCheck(number)) return { valid: false, error: 'Invalid card number (Luhn check failed).' };

    if (!/^\d{4}$/.test(expiryMMYY)) return { valid: false, error: 'Expiry must be in MMYY format.' };
    const mm = parseInt(expiryMMYY.substring(0, 2), 10);
    const yy = parseInt('20' + expiryMMYY.substring(2, 4), 10);
    
    const currentYear = new Date().getFullYear();
    const currentMonth = new Date().getMonth() + 1; // Month is 0-indexed

    if (mm < 1 || mm > 12) return { valid: false, error: 'Invalid expiry month.' };
    if (yy < currentYear || (yy === currentYear && mm < currentMonth)) return { valid: false, error: 'Card has expired.' };

    if (!/^\d{3,4}$/.test(cvv)) return { valid: false, error: 'CVV must be 3 or 4 digits.' };

    return { valid: true };
}
