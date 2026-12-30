alter table maison.products add column if not exists longevity text not null default '';
alter table maison.products add column if not exists sillage text not null default '';

insert into maison.settings (key, value) values
  ('brand_name', 'Maison ANAS'),
  ('phone', '01038592588'),
  ('facebook_url', 'https://www.facebook.com/share/1DYpo4r9eU/')
on conflict (key) do update set value = excluded.value;

delete from maison.settings where key in ('phone_1','phone_2');

update maison.products set longevity = 'نموذج: ٦–٨ ساعات', sillage = 'نموذج: متوسط' where name like '%تجريبي%';

select key, value from maison.settings order by key;
