grant usage on schema maison to service_role;
grant all privileges on all tables in schema maison to service_role;
grant all privileges on all sequences in schema maison to service_role;
grant execute on all functions in schema maison to service_role;
select has_schema_privilege('service_role','maison','USAGE') as svc_schema,
       has_table_privilege('service_role','maison.push_subscriptions','SELECT') as svc_push;
