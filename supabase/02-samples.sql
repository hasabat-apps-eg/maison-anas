insert into maison.admins (user_id, email)
select id, email from auth.users where email = 'gamalabdalrhman71@gmail.com'
on conflict (user_id) do nothing;

update maison.settings set value = '01129420356' where key = 'whatsapp';

insert into maison.products (id, name, category, price, old_price, tagline, description, notes_top, notes_heart, notes_base, sort_order) values
 ('a1111111-1111-4111-8111-111111111111','عينة ١ — عود الليل (منتج تجريبي)','oud',950,1200,'عود وصندل — ١٠٠ مل','منتج تجريبي لعرض شكل الصفحة. مش منتج حقيقي، والسعر والريحة مش حقيقيين. صاحب البراند بيمسحه ويحط منتجاته.','مثال: برجموت، فلفل وردي','مثال: عود، صندل','مثال: مسك، عنبر',1),
 ('a2222222-2222-4222-8222-222222222222','عينة ٢ — مسك أبيض (منتج تجريبي)','unisex',700,null,'مسك ناعم — ٥٠ و١٠٠ مل','منتج تجريبي لعرض شكل الصفحة. مش منتج حقيقي.','مثال: مسك أبيض','مثال: ياسمين','مثال: خشب الكشمير',2),
 ('a3333333-3333-4333-8333-333333333333','عينة ٣ — ورد طائفي (منتج تجريبي)','women',1100,1350,'ورد ومسك — ٥٠ و١٠٠ مل','منتج تجريبي لعرض شكل الصفحة. مش منتج حقيقي.','مثال: ورد','مثال: بنفسج','مثال: مسك أبيض',3),
 ('a4444444-4444-4444-8444-444444444444','عينة ٤ — جلد وتوابل (منتج تجريبي)','men',850,null,'جلد وتوابل — ١٠٠ مل','منتج تجريبي لعرض شكل المنتج اللي خلص من المخزن. مش منتج حقيقي.','مثال: توابل','مثال: جلد','مثال: باتشولي',4),
 ('a5555555-5555-4555-8555-555555555555','عينة ٥ — معطر جو: ياسمين (منتج تجريبي)','room',250,null,'معطر جو — ٢٥٠ مل','منتج تجريبي لعرض قسم معطرات الجو. مش منتج حقيقي.','مثال: ياسمين','مثال: حمضيات','مثال: مسك',5)
on conflict (id) do nothing;

update maison.products set is_sold_out = true where id = 'a4444444-4444-4444-8444-444444444444';

insert into maison.product_sizes (product_id, label, price, old_price, sort_order) values
 ('a1111111-1111-4111-8111-111111111111','٥٠ مل',550,650,1),
 ('a1111111-1111-4111-8111-111111111111','١٠٠ مل',950,1200,2),
 ('a2222222-2222-4222-8222-222222222222','٥٠ مل',450,null,1),
 ('a2222222-2222-4222-8222-222222222222','١٠٠ مل',700,null,2),
 ('a3333333-3333-4333-8333-333333333333','٥٠ مل',650,800,1),
 ('a3333333-3333-4333-8333-333333333333','١٠٠ مل',1100,1350,2),
 ('a4444444-4444-4444-8444-444444444444','١٠٠ مل',850,null,1),
 ('a5555555-5555-4555-8555-555555555555','٢٥٠ مل',250,null,1);

insert into maison.product_images (product_id, path, sort_order) values
 ('a1111111-1111-4111-8111-111111111111','./sample-images/oud.png',1),
 ('a2222222-2222-4222-8222-222222222222','./sample-images/musk.png',1),
 ('a3333333-3333-4333-8333-333333333333','./sample-images/rose.png',1),
 ('a4444444-4444-4444-8444-444444444444','./sample-images/leather.png',1),
 ('a5555555-5555-4555-8555-555555555555','./sample-images/room.png',1);

select (select count(*) from maison.products) as products,
       (select count(*) from maison.product_sizes) as sizes,
       (select count(*) from maison.admins) as admins,
       (select value from maison.settings where key='whatsapp') as wa;
