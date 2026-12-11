insert into public.culture_categories (name, emoji, slug, description, region, order_index)
values
  ('Agriculture', '🌾', 'agriculture', 'Agriculture, farming, and food production worldwide', 'world', 20),
  ('African Agriculture', '🌍', 'african-agriculture', 'African farming, crops, livestock, and food systems', 'africa', 13),
  ('Farming & Livestock', '🐄', 'farming-livestock', 'Crop farming, animal husbandry, and livestock care', 'world', 21),
  ('AgriTech & Innovation', '🚜', 'agritech-innovation', 'Technology, tools, and innovation for agriculture', 'world', 22),
  ('Sustainable Farming', '🌱', 'sustainable-farming', 'Regenerative practices, soil health, and sustainable agriculture', 'world', 23),
  ('Food Systems & Security', '🌾', 'food-security', 'Food production, access, and resilient food systems', 'world', 24)
on conflict (slug) do update
set name = excluded.name,
    emoji = excluded.emoji,
    description = excluded.description,
    region = excluded.region,
    order_index = excluded.order_index,
    is_active = true;
