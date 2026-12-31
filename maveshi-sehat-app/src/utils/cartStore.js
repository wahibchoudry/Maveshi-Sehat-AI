
let cart = [];
let listeners = [];

export const getCart = () => cart;

export const getCartCount = () => {
  return cart.reduce((sum, item) => sum + item.quantity, 0);
};

export const getCartTotal = () => {
  return cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
};

const notify = () => {
  listeners.forEach(listener => {
    try {
      listener([...cart]);
    } catch (e) {
      console.error("Error in cartStore listener:", e);
    }
  });
};

/** Adds one unit. Returns 'added', or why it could not: 'other_pharmacy' (an order goes to one pharmacy) or 'max_stock'. */
export const addToCart = (medicine) => {
  if (cart.length > 0 && cart[0].pharmacyId !== medicine.pharmacy_id) return 'other_pharmacy';
  const existing = cart.find(item => item.id === medicine.id);
  if ((existing?.quantity || 0) >= medicine.stock) return 'max_stock';
  if (existing) {
    existing.quantity += 1;
  } else {
    cart.push({
      id: medicine.id,
      name: medicine.name,
      nameUrdu: medicine.name_urdu || '',
      price: Number.parseFloat(medicine.price),
      strength: medicine.strength || 'units',
      dosageForm: medicine.dosage_form || 'Medicine',
      category: medicine.category,
      pharmacyId: medicine.pharmacy_id,
      stock: medicine.stock,
      prescriptionRequired: medicine.prescription_required === true,
      quantity: 1
    });
  }
  notify();
  return 'added';
};

export const updateQuantity = (medicineId, quantity) => {
  const item = cart.find(item => item.id === medicineId);
  if (item) {
    item.quantity = Math.max(1, Math.min(quantity, item.stock));
    notify();
  }
};

/** Applies the current prices sent by the server: [{ medicineId, price }]. */
export const updatePrices = (prices) => {
  prices.forEach(({ medicineId, price }) => {
    const item = cart.find(cartItem => cartItem.id === medicineId);
    if (item) item.price = price;
  });
  notify();
};

export const removeFromCart = (medicineId) => {
  cart = cart.filter(item => item.id !== medicineId);
  notify();
};

export const clearCart = () => {
  cart = [];
  notify();
};

export const subscribeCart = (listener) => {
  listeners.push(listener);
  return () => {
    listeners = listeners.filter(l => l !== listener);
  };
};
