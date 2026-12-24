-- 2026-12-24 (Tarek): Potatoes gets its own packing station list (Shipments > Configurations, edited by Salah), separate from
-- System config packhouses/farms and from the Other Field crops stations. Copy of the 7 stations it had (4 on, 3 off); label_ar = the
-- text Potatoes shipments save (El Khair is saved in English). Saved shipments unchanged.
INSERT INTO public.ref_options(product_id,list_key,code,label_ar,label_en,active,sort_order) VALUES
('potatoes','packing_station','STN_PT_SALMA','سلمى','Salma',true,10),
('potatoes','packing_station','STN_PT_MARIAM','مريم','Mariam',true,20),
('potatoes','packing_station','STN_PT_KAFR_ELZAYAT','كفر الزيات','Kafr El Zayat',false,30),
('potatoes','packing_station','STN_PT_EL_KHAIR','El Khair','El Khair',true,40),
('potatoes','packing_station','STN_PT_HALIMA','حليمه','Halima Packhouse',true,50),
('potatoes','packing_station','STN_PT_EL_SALHEYA','الصالحية','El Salheya',false,60),
('potatoes','packing_station','STN_PT_EL_ADHAM','الادهم','El Adham',false,70);
