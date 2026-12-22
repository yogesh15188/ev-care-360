-- =============================================================================
-- EV CARE 360 — 0014 Reference & demonstration data
-- Tata Motors Electric Vehicles is the initial demonstration manufacturer.
-- Technical specifications (battery kWh, range) are intentionally left NULL and
-- flagged specs_verified = false: Super Admins maintain verified data.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Roles
-- -----------------------------------------------------------------------------
insert into public.roles (key, name, description, is_privileged, requires_mfa, permissions) values
  ('customer', 'Customer', 'EV owner who registers vehicles and raises complaints.',
   false, false, '{"raise_complaint":true,"track_complaint":true,"manage_vehicles":true,"chat":true,"feedback":true}'),
  ('dealership_owner', 'Dealership / Branch Owner', 'Manages complaints assigned to authorised dealership branches.',
   true, true, '{"accept_complaint":true,"schedule_inspection":true,"diagnose":true,"estimate":true,"resolve":true,"escalate":true,"chat":true,"reports":true}'),
  ('manufacturer_owner', 'Company Owner / Manufacturer', 'Oversees the dealership network, escalations and warranty decisions.',
   true, true, '{"view_network":true,"decide_warranty":true,"decide_spare_parts":true,"resolve":true,"analytics":true,"chat":true,"reports":true}'),
  ('super_admin', 'Super Administrator', 'Platform owner with controlled, fully audited oversight.',
   true, true, '{"manage_users":true,"manage_organisations":true,"manage_catalogue":true,"manage_complaints":true,"manage_system":true,"audit":true}')
on conflict (key) do update
  set name = excluded.name, description = excluded.description, is_privileged = excluded.is_privileged,
      requires_mfa = excluded.requires_mfa, permissions = excluded.permissions;

-- -----------------------------------------------------------------------------
-- Initial manufacturer: Tata Motors Electric Vehicles
-- -----------------------------------------------------------------------------
insert into public.manufacturers (name, slug, legal_name, website, support_email, status, settings)
values (
  'Tata Motors Electric Vehicles', 'tata-motors-ev', 'Tata Motors Limited — EV Division',
  'https://ev.tatamotors.com', 'evcare@tatamotors.example', 'active',
  jsonb_build_object('country', 'IN', 'demo', true, 'brand_color', '#2563EB', 'languages', jsonb_build_array('en', 'ta', 'hi'))
)
on conflict (slug) do nothing;

-- -----------------------------------------------------------------------------
-- Demonstration dealership network (Tamil Nadu & Karnataka)
-- -----------------------------------------------------------------------------
insert into public.dealerships (manufacturer_id, name, legal_name, code, email, phone, status, onboarded_at)
select m.id, x.name, x.legal_name, x.code, x.email, x.phone, 'active', timezone('utc', now())
from public.manufacturers m
cross join (values
  ('Sree Renga Motors — Tata EV, Coimbatore', 'Sree Renga Motors Pvt Ltd', 'TN-CBE-001', 'service.cbe@sreerenga.example', '+914224200100'),
  ('KUN Motors — Tata EV, Chennai', 'KUN Motors Pvt Ltd', 'TN-CHN-001', 'service.chn@kunmotors.example', '+914442001100'),
  ('Prerana Motors — Tata EV, Bengaluru', 'Prerana Motors Pvt Ltd', 'KA-BLR-001', 'service.blr@prerana.example', '+918025201200')
) as x(name, legal_name, code, email, phone)
where m.slug = 'tata-motors-ev'
on conflict (code) do nothing;

insert into public.branches (dealership_id, name, code, address_line, city, district, state, pincode, phone, latitude, longitude, status)
select d.id, x.branch_name, x.code, x.address_line, x.city, x.district, x.state, x.pincode, x.phone, x.lat, x.lng, 'active'
from public.dealerships d
join (values
  ('TN-CBE-001', 'Coimbatore — Avinashi Road Service Centre', 'CBE-01', '451 Avinashi Road, Peelamedu', 'Coimbatore', 'Coimbatore', 'Tamil Nadu', '641004', '+914224200101', 11.0267, 77.0064),
  ('TN-CBE-001', 'Tiruppur — Service Centre', 'TIR-01', '18 Kumaran Road', 'Tiruppur', 'Tiruppur', 'Tamil Nadu', '641601', '+914214220101', 11.1085, 77.3411),
  ('TN-CHN-001', 'Chennai — OMR Service Centre', 'CHN-01', '210 Old Mahabalipuram Road, Sholinganallur', 'Chennai', 'Chennai', 'Tamil Nadu', '600119', '+914442001101', 12.9010, 80.2279),
  ('KA-BLR-001', 'Bengaluru — Whitefield Service Centre', 'BLR-01', '96 Whitefield Main Road', 'Bengaluru', 'Bengaluru Urban', 'Karnataka', '560066', '+918025201201', 12.9698, 77.7500)
) as x(dealer_code, branch_name, code, address_line, city, district, state, pincode, phone, lat, lng)
  on x.dealer_code = d.code
on conflict (dealership_id, code) do nothing;

-- -----------------------------------------------------------------------------
-- Tata EV model line-up (dynamically manageable through the Super Admin panel)
-- -----------------------------------------------------------------------------
insert into public.vehicle_models (manufacturer_id, name, slug, segment, body_type, sort_order)
select m.id, x.name, x.slug, x.segment, x.body_type, x.sort_order
from public.manufacturers m
cross join (values
  ('Tata Tiago.ev', 'tiago-ev', 'Compact EV', 'hatchback', 1),
  ('Tata Tigor.ev', 'tigor-ev', 'Compact Sedan EV', 'sedan', 2),
  ('Tata Punch.ev', 'punch-ev', 'Micro SUV EV', 'suv', 3),
  ('Tata Nexon.ev', 'nexon-ev', 'Compact SUV EV', 'suv', 4),
  ('Tata Curvv.ev', 'curvv-ev', 'Coupe SUV EV', 'crossover', 5),
  ('Tata Harrier.ev', 'harrier-ev', 'SUV EV', 'suv', 6),
  ('Tata Sierra.ev', 'sierra-ev', 'SUV EV', 'suv', 7)
) as x(name, slug, segment, body_type, sort_order)
where m.slug = 'tata-motors-ev'
on conflict (manufacturer_id, slug) do nothing;

-- Variant trims are catalogue data. Battery / range specs stay NULL until verified by the operator.
insert into public.vehicle_variants (model_id, name, battery_capacity_kwh, range_km, specs_verified, data_source, sort_order)
select vm.id, x.variant, null, null, false, 'pending_verification', x.sort_order
from public.vehicle_models vm
join public.manufacturers m on m.id = vm.manufacturer_id and m.slug = 'tata-motors-ev'
join (values
  ('tiago-ev', 'XE', 1), ('tiago-ev', 'XM', 2), ('tiago-ev', 'XR', 3), ('tiago-ev', 'XZ+', 4), ('tiago-ev', 'XZ+ Tech Lux', 5),
  ('tigor-ev', 'XE', 1), ('tigor-ev', 'XM', 2), ('tigor-ev', 'XR', 3), ('tigor-ev', 'XZ+', 4),
  ('punch-ev', 'Smart', 1), ('punch-ev', 'Smart+', 2), ('punch-ev', 'Adventure', 3), ('punch-ev', 'Empowered', 4), ('punch-ev', 'Empowered+', 5),
  ('nexon-ev', 'Creative', 1), ('nexon-ev', 'Creative+', 2), ('nexon-ev', 'Fearless', 3), ('nexon-ev', 'Fearless+', 4), ('nexon-ev', 'Empowered', 5), ('nexon-ev', 'Empowered+', 6),
  ('curvv-ev', 'Creative', 1), ('curvv-ev', 'Accomplished', 2), ('curvv-ev', 'Accomplished+', 3), ('curvv-ev', 'Empowered+', 4),
  ('harrier-ev', 'Fearless', 1), ('harrier-ev', 'Fearless+', 2), ('harrier-ev', 'Empowered', 3), ('harrier-ev', 'Empowered+', 4),
  ('sierra-ev', 'Standard', 1), ('sierra-ev', 'Long Range', 2)
) as x(model_slug, variant, sort_order) on x.model_slug = vm.slug
on conflict (model_id, name) do nothing;

-- -----------------------------------------------------------------------------
-- Complaint categories (platform-wide, 23 categories)
-- -----------------------------------------------------------------------------
insert into public.complaint_categories (code, name, description, icon, default_priority, is_safety_critical, triggers_emergency, sort_order)
values
  ('battery_degradation', 'Battery degradation', 'Reduced battery capacity or faster-than-expected drain', 'BatteryCharging', 'medium', false, false, 1),
  ('battery_overheating', 'Battery overheating', 'High battery temperature warnings or hot battery pack', 'Thermometer', 'high', true, true, 2),
  ('charging_failure', 'Charging failure', 'Vehicle does not charge or charging stops unexpectedly', 'PlugZap', 'high', false, false, 3),
  ('slow_charging', 'Slow charging', 'Charging slower than usual on AC or DC', 'Timer', 'medium', false, false, 4),
  ('reduced_range', 'Reduced driving range', 'Noticeable drop in range or high consumption', 'Gauge', 'medium', false, false, 5),
  ('motor_malfunction', 'Motor malfunction', 'Loss of power, noise or vibration from the motor', 'Cog', 'high', true, false, 6),
  ('vehicle_starting_issue', 'Vehicle starting issue', 'Vehicle fails to power on or start', 'PowerOff', 'high', false, false, 7),
  ('software_malfunction', 'Software malfunction', 'Infotainment or ECU software errors', 'Cpu', 'medium', false, false, 8),
  ('dashboard_warning', 'Dashboard warning lights', 'Warning lights or error messages on the cluster', 'TriangleAlert', 'medium', false, false, 9),
  ('electrical_problems', 'Electrical problems', 'Wiring, lights, 12V battery or electrical faults', 'Zap', 'medium', false, false, 10),
  ('regen_braking', 'Regenerative braking issues', 'Regen braking weak, inconsistent or unavailable', 'RotateCcw', 'medium', false, false, 11),
  ('brake_problems', 'Brake problems', 'Weak, noisy or unresponsive brakes', 'OctagonAlert', 'high', true, true, 12),
  ('suspension_problems', 'Suspension problems', 'Noise, stiffness or uneven ride', 'Wave', 'low', false, false, 13),
  ('steering_problems', 'Steering problems', 'Stiff, noisy or misaligned steering', 'CircleDot', 'high', true, false, 14),
  ('air_conditioning', 'Air conditioning problems', 'AC not cooling or blower issues', 'Snowflake', 'low', false, false, 15),
  ('infotainment', 'Infotainment issues', 'Touchscreen, connectivity or audio problems', 'MonitorSpeaker', 'low', false, false, 16),
  ('charging_port_damage', 'Charging port damage', 'Physical damage or loose charging port', 'Cable', 'medium', false, false, 17),
  ('home_charger_problems', 'Home charger problems', 'Wall-box or portable charger issues', 'House', 'medium', false, false, 18),
  ('unexpected_shutdown', 'Unexpected vehicle shutdown', 'Vehicle powers off or enters limp mode while driving', 'Power', 'critical', true, true, 19),
  ('warranty_related', 'Warranty-related complaints', 'Warranty coverage, denial or claim delays', 'ShieldCheck', 'medium', false, false, 20),
  ('dealership_service', 'Dealership service complaints', 'Service quality, delays or staff behaviour', 'Store', 'medium', false, false, 21),
  ('spare_parts_delay', 'Spare parts delays', 'Parts unavailable or delayed', 'Package', 'medium', false, false, 22),
  ('other', 'Other issues', 'Anything not covered by the categories above', 'CircleHelp', 'low', false, false, 23)
on conflict (coalesce(manufacturer_id, '00000000-0000-0000-0000-000000000000'::uuid), code) do nothing;

-- -----------------------------------------------------------------------------
-- SLA rules (global defaults, fully configurable by Super Admin)
-- -----------------------------------------------------------------------------
insert into public.sla_rules (manufacturer_id, name, priority, ack_minutes, resolve_minutes,
                              escalate_to_manufacturer_after_minutes, notify_super_admin_after_minutes,
                              reminder_offsets_minutes, auto_close_after_days, is_active)
select null, x.name, x.priority::public.complaint_priority, x.ack_minutes, x.resolve_minutes,
       x.ack_minutes, x.ack_minutes * 2, x.reminders, x.auto_close_days, true
from (values
  ('Emergency — immediate response', 'emergency', 15, 240, '{15,30}', 7),
  ('Critical — acknowledge within 1 hour', 'critical', 60, 1440, '{60,240}', 7),
  ('High — acknowledge within 4 hours', 'high', 240, 2880, '{240,720}', 7),
  ('Medium — acknowledge within 24 hours', 'medium', 1440, 4320, '{720,1440}', 7),
  ('Low — acknowledge within 48 hours', 'low', 2880, 7200, '{1440,2880}', 10)
) as x(name, priority, ack_minutes, resolve_minutes, reminders, auto_close_days)
where not exists (
  select 1 from public.sla_rules r where r.manufacturer_id is null and r.priority = x.priority::public.complaint_priority and r.is_active
);

-- -----------------------------------------------------------------------------
-- Emergency contacts (verified national helplines; manufacturer contacts await verification)
-- -----------------------------------------------------------------------------
insert into public.emergency_contacts (manufacturer_id, label, description, phone, is_24x7, is_verified, verified_at, sort_order)
select null, 'National Emergency Number (India)', 'Police, fire and emergency response', '112', true, true, timezone('utc', now()), 1
where not exists (select 1 from public.emergency_contacts where phone = '112');
insert into public.emergency_contacts (manufacturer_id, label, description, phone, is_24x7, is_verified, verified_at, sort_order)
select null, 'Ambulance (India)', 'Medical emergency ambulance service', '108', true, true, timezone('utc', now()), 2
where not exists (select 1 from public.emergency_contacts where phone = '108');
insert into public.emergency_contacts (manufacturer_id, label, description, phone, is_24x7, is_verified, sort_order)
select m.id, 'Tata Motors EV Customer Care', 'Demo contact — verify with the manufacturer before enabling in production',
       '18002097979', true, false, 3
from public.manufacturers m where m.slug = 'tata-motors-ev'
  and not exists (select 1 from public.emergency_contacts where label = 'Tata Motors EV Customer Care');

-- -----------------------------------------------------------------------------
-- Platform settings
-- -----------------------------------------------------------------------------
insert into public.platform_settings (key, value, description, category) values
  ('branding', '{"product":"EV Care 360","tagline":"Report. Track. Resolve.","primary":"#2563EB","cyan":"#06B6D4","navy":"#0F172A"}'::jsonb, 'Product branding tokens', 'branding'),
  ('retention', '{"audit_log_days":730,"notification_days":180,"attachment_retention_days":1825}'::jsonb, 'Data retention windows', 'security'),
  ('uploads', '{"image_mb":10,"video_mb":100,"audio_mb":25,"document_mb":25}'::jsonb, 'Client and server upload limits', 'security'),
  ('ai', '{"enabled":false,"provider":"google_gemini","model":"gemini-2.0-flash","human_review_required":true,"features":{"classification":true,"summarization":true,"transcription":true,"duplicate_detection":true,"chatbot":true,"trend_analysis":true}}'::jsonb, 'AI assistant layer configuration (API key stored as an edge-function secret)', 'ai'),
  ('notifications', '{"fcm_enabled":false,"quiet_hours":{"start":"22:00","end":"07:00"}}'::jsonb, 'Push notification configuration', 'notifications'),
  ('security', '{"mfa_required_privileged":true,"signed_url_expiry_seconds":300,"session_idle_minutes":60,"max_upload_attempts_per_hour":60}'::jsonb, 'Security policy configuration', 'security'),
  ('localisation', '{"default_language":"en","supported_languages":["en","ta","hi"]}'::jsonb, 'Supported languages', 'general')
on conflict (key) do nothing;
