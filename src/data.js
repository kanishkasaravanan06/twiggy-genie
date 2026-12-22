// The ONLY file that knows the dataset's field names. Matches dataset v1.
import fs from 'node:fs';
const read = f => JSON.parse(fs.readFileSync(new URL(`../data/${f}`, import.meta.url)));
const yes = v => v === true || ['true', 'yes', '1'].includes(String(v).toLowerCase());
const list = v => v == null ? null : (Array.isArray(v) ? v : String(v).split(/[,;|]/))
  .map(s => s.trim().toLowerCase()).filter(s => s && s !== 'none');

export const restaurants = new Map(read('restaurants.json').map(r => [String(r.id ?? r.restaurant_id), {
  id: String(r.id ?? r.restaurant_id), name: r.name, city: String(r.city).toLowerCase(),
  cuisine: String(r.cuisine), rating: Number(r.rating),
  lat: Number(r.lat ?? r.location?.lat), lng: Number(r.lng ?? r.location?.lng),
  open: r.is_open === undefined ? true : yes(r.is_open),
}]));   // free-text descriptions are never loaded, so injected text can't reach a model

export const dishes = new Map(read('dishes.json').map(d => [String(d.id ?? d.dish_id), {
  id: String(d.id ?? d.dish_id), restaurantId: String(d.restaurant_id), name: d.name,
  price: Number(d.price), veg: d.veg_type === 'veg', egg: d.veg_type === 'egg',
  jain: yes(d.jain_friendly ?? d.jain), spice: d.spice_level,
  allergens: list(d.allergens), prep: Number(d.prep_minutes), rating: Number(d.rating),
}]));
