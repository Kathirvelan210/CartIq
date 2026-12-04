export const departments = {
  'Vegetables': { label: 'Fresh Vegetables', search: 'vegetables', suggestions: ['tomato', 'onion', 'potato', 'carrot', 'beans'] },
  'Fruits': { label: 'Fresh Fruits', search: 'fruits', suggestions: ['apple', 'banana', 'orange', 'grapes', 'mango'] },
  'Milk and Dairy': { label: 'Dairy, Bread & Eggs', search: 'dairy', suggestions: ['milk', 'bread', 'eggs', 'curd', 'paneer', 'butter', 'cheese'] },
  'Rice and Grains': { label: 'Rice, Atta & Dal', search: 'rice', suggestions: ['basmati rice', 'atta', 'dal', 'wheat'] },
  'Cooking Oil': { label: 'Oils, Ghee & Masala', search: 'cooking oil', suggestions: ['sunflower oil', 'mustard oil', 'ghee', 'masala'] },
  'Meat and Fish': { label: 'Chicken, Meat & Fish', search: 'meat', suggestions: ['chicken', 'mutton', 'fish'] },
  'Pastes and Sauces': { label: 'Pastes & Sauces', search: 'sauces', suggestions: ['tomato ketchup', 'ginger garlic paste', 'soy sauce'] },
  'Breakfast and Cereals': { label: 'Breakfast Foods', search: 'cereals', suggestions: ['oats', 'corn flakes', 'muesli'] },
  'Chocolate and Ice Cream': { label: 'Chocolates & Ice Cream', search: 'chocolate', suggestions: ['dark chocolate', 'milk chocolate', 'ice cream'] },
  'Snacks': { label: 'Chips & Munchies', search: 'snacks', suggestions: ['chips', 'popcorn', 'pretzels'] },
  'Beverages': { label: 'Drinks & Juices', search: 'beverages', suggestions: ['fruit juice', 'soft drinks', 'coconut water'] },
  'Coffee and Tea': { label: 'Coffee & Tea', search: 'tea', suggestions: ['coffee', 'green tea', 'black tea'] },
  'Ready to Cook': { label: 'Ready to Eat & Cook', search: 'ready to cook', suggestions: ['instant noodles', 'idli batter', 'ready meals'] },
  'Biscuits and Bakery': { label: 'Biscuits & Cookies', search: 'biscuits', suggestions: ['biscuits', 'cookies', 'crackers'] },
  'Indian Sweets': { label: 'Indian Sweets', search: 'indian sweets', suggestions: ['gulab jamun', 'laddu', 'barfi'] },
  'Indian Snacks': { label: 'Indian Snacks', search: 'namkeen', suggestions: ['mixture', 'bhujia', 'murukku'] },
  'Laundry and Dishcare': { label: 'Laundry & Dishcare', search: 'laundry detergent', suggestions: ['washing powder', 'dishwashing liquid', 'dish soap'] },
  'Household Essentials': { label: 'Household Cleaners', search: 'household', suggestions: ['floor cleaner', 'toilet cleaner', 'glass cleaner'] },
  'Hardware and Electricals': { label: 'Hardware & Electricals', search: 'electrical supplies', suggestions: ['batteries', 'light bulbs', 'extension boards'] },
  'Home Utilities': { label: 'Home Utilities', search: 'home utilities', suggestions: ['garbage bags', 'air freshener', 'storage boxes'] },
  'Tissues and Napkins': { label: 'Tissues & Napkins', search: 'tissues', suggestions: ['paper napkins', 'facial tissues', 'toilet paper'] },
  'Vehicle Accessories': { label: 'Vehicle Accessories', search: 'vehicle accessories', suggestions: ['car freshener', 'car cleaner', 'chain lubricant'] },
  'Kitchen Utilities': { label: 'Kitchen Utilities', search: 'kitchen utilities', suggestions: ['water bottles', 'baking paper', 'aluminium foil'] },
  'PC and Electronics': { label: 'PC & Electronics', search: 'electronics', suggestions: ['chargers', 'earphones', 'usb cables'] },
  'Dals and Pulses': { label: 'Dals & Pulses', search: 'dal', suggestions: ['toor dal', 'moong dal', 'urad dal', 'chana dal'] },
  'Atta and Flour': { label: 'Atta & Flour', search: 'flour', suggestions: ['atta', 'wheat flour', 'besan'] },
  'Personal Care': { label: 'Personal Care', search: 'personal care', suggestions: ['soap', 'shampoo', 'toothpaste'] },
  'Baby Products': { label: 'Baby Products', search: 'baby care', suggestions: ['baby diapers', 'baby wipes'] },
  'Frozen Foods': { label: 'Frozen Foods', search: 'frozen food', suggestions: ['frozen peas', 'frozen vegetables', 'frozen snacks'] },
} as const;

export type GroceryCategory = keyof typeof departments;
export const allDepartments = Object.keys(departments) as GroceryCategory[];
export const moreDepartments: readonly GroceryCategory[] = ['Dals and Pulses', 'Atta and Flour', 'Personal Care', 'Baby Products', 'Frozen Foods'];
export const featuredDepartments = allDepartments.filter(id => !moreDepartments.includes(id));
