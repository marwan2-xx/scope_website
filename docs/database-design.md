# Scope MongoDB design

Scope uses seven Mongoose models. MongoDB stores accounts, clip metadata, engagement, and livestream records. The backend serves original and transcoded video from the filesystem. Redis stores BullMQ job state.

| Collection | Fields and constraints |
| --- | --- |
| `users` | `_id` ObjectId. `username` required string, 3–30 characters. `email` required unique lowercase string with email validation. `passwordHash` required string excluded from default queries. `role` enum (user, admin). `avatarUrl` string. `clipSort` enum (newest, popular, oldest). |
| `clips` | `_id` ObjectId. `uploader` required reference to a user. `title` required string up to 100 characters. `description` string up to 1,000 characters. `game`, `originalFile`, `hlsMasterPlaylist`, `errorMessage`, and `editRevision` strings. `status` enum (draft, processing, ready, failed). `videoEdits` mixed value validated by the editing service. `editStatus` enum (processing, ready, failed). `views` nonnegative number. |
| `comments` | `_id` ObjectId. `clipId` and `author` required references to a clip and a user. `text` required string up to 500 characters. |
| `cliplikes` | `_id` string in the format `clipId:userId`, allowing one like per user per clip. `clipId` required indexed reference to a clip. |
| `streams` | `_id` ObjectId. `streamerId` required reference to a user. `title` required string up to 100 characters. `agoraChannelName` required unique string up to 64 characters. `source` enum (camera, obs). `ingressRegion` and `ingressKey` strings excluded from default queries. `status` enum (created, live, ended). `startedAt` and `endedAt` dates. |
| `livecomments` | `_id` ObjectId. `streamId` and `author` required references to a stream and a user. `text` required string up to 500 characters. |
| `livereactions` | `_id` ObjectId. `streamId` and `userId` required references to a stream and a user. `type` required enum (like, love, fire, laugh). Each reaction is an event. |

Mongoose adds `createdAt` and `updatedAt` to all seven models except `ClipLike`. A user can own many clips and streams. Clip comments and likes belong to a clip, while live comments and reactions belong to a stream. Deleting a clip also removes its comments and likes.

Clip indexes cover creation date, uploader with status, and title/game text. Clip comments are indexed by clip and creation date. Streams are indexed by status and start time. Live comments and reactions are indexed by stream, creation time, and ID.
