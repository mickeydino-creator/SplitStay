const CATEGORY_KEYWORDS = {
  rent: ['rent', 'lease', 'landlord', 'mortgage'],
  utilities: [
    'electric', 'electricity', 'water', 'gas bill', 'internet', 'wifi',
    'cable', 'utility', 'utilities', 'trash', 'sewer', 'heating',
  ],
  groceries: [
    'grocery', 'groceries', 'supermarket', 'market', 'food shop',
    'costco', 'walmart', 'trader', 'whole foods', 'aldi',
  ],
};

export function autoCategorize(description) {
  const text = description.toLowerCase();
  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    if (keywords.some((k) => text.includes(k))) {
      return category;
    }
  }
  return 'other';
}
