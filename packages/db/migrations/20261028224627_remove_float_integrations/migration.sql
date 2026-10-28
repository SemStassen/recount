-- Float is an Import Source, so a Workspace can no longer connect it.
DELETE FROM "integrations" WHERE "provider" = 'float';
