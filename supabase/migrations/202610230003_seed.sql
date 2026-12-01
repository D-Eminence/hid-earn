insert into public.facility_categories(name) values
 ('Hospital'),('Clinic'),('Laboratory'),('Pharmacy'),('Diagnostic Centre'),('Medical Outreach Organization'),('Other Healthcare Organization'),('Other Eligible Customer');
-- Defaults intentionally unconfigured: administrators must enter approved rates.
insert into public.services(name,description) values
 ('Health ID Patient Identity','Connected patient identification'),('Hospital EMR','Electronic medical records for hospitals'),
 ('Laboratory Management','Laboratory workflows and results'),('Pharmacy Management','Pharmacy operations'),
 ('Medical Outreach','Community health outreach'),('HID Migrate','Migration into the Health ID ecosystem'),
 ('Health ID API Integration','Integrations with Health ID'),('Other Services','Other eligible Health ID services');
