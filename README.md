# CodeSaga execution worker

This service runs C++, Java and Python submissions for the [socket gateway](https://github.com/jamesnagar11/codesaga-socket). The [worker loop](src/index.ts) uses separate Redis connections for blocking reads and result publication.

## Queue contract

- The gateway pushes requests to the left of `submissions`. Workers use `BRPOP submissions 0` to wait for the oldest request.
- Each worker publishes the result to `workerResults`. The gateway uses the socket ID to find the browser session.
- Multiple workers can share the queue. A pop removes the item immediately, so a crash after the pop can leave a request without a verdict.

## Verify a change

Run `npm ci` and `npm run build` to check TypeScript compilation. For an integration check, use a disposable isolated runner and a trusted sample submission. Configure the gateway and worker to use the same `REDIS_URL`. Confirm the gateway receives the result for the originating socket.

Keep the runner isolated from host files and credentials. A successful build alone does not establish runtime isolation.
