--liquibase formatted sql

-- The principal name of a session is now the user id, so that all sessions of a user can be found. Sessions stored
-- before are named after the text form of SignedInUser, 'SignedInUser(userId=7, provider=GITHUB, admin=false)'.
--changeset ktblog:0016-index-sessions-by-user-id
UPDATE spring_session
SET principal_name = substring(principal_name FROM 'userId=([0-9]+)')
WHERE principal_name LIKE 'SignedInUser(%';
--rollback empty
