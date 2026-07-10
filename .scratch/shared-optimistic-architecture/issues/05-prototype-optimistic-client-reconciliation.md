# Prototype Optimistic Client Reconciliation

Type: prototype
Status: open
Blocked by: 02, 04

## Question

How should the selected client stack compose read-only synced state with ordered pending commands, execute eligible shared logic, handle transient retries and out-of-order responses, reproject later work after acknowledgement or rejection, and surface structured failures without allowing client infrastructure into the domain module?
