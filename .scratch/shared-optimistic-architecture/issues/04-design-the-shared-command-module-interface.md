# Design the Shared Command Module Interface

Type: prototype
Status: open
Blocked by: 01

## Question

What small, deep module interface should expose Tracked Time commands and read-model needs while hiding repositories, state loading, validation order, execution policy, result construction, and runtime-specific adapters, so the same business behavior can run optimistically in the browser and authoritatively on the server?
