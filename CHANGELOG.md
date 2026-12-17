# Changelog

## [1.4.0](https://github.com/governify-next/authenticator/compare/v1.3.0...v1.4.0) (2026-12-17)


### Features

* basic GitHub login/signup implementation ([4d0b44f](https://github.com/governify-next/authenticator/commit/4d0b44f7bfe1d26aee51492c6d8d8ae831372333))
* basic password reset flow ([1f5b729](https://github.com/governify-next/authenticator/commit/1f5b729af509227af515c40bbdf0009cdf8faa1f))
* env vars for email sending ([61f5d6e](https://github.com/governify-next/authenticator/commit/61f5d6e1c7bbdb6361c3aed73e356033ab06bdf6))
* get itself a token for service calls ([0bdcee1](https://github.com/governify-next/authenticator/commit/0bdcee17410b56258a5e0cad2b34ed885ba225c9))
* get service token for authenticator itself ([b15846d](https://github.com/governify-next/authenticator/commit/b15846d947b3185dfcb34c742b6ff6f25959ae5b))
* implement bootstrap overwrite configuration for default users and service clients ([ea01e3a](https://github.com/governify-next/authenticator/commit/ea01e3a5778521722f4fc36e937aa77a9ea601a6))
* new release ([cc4445e](https://github.com/governify-next/authenticator/commit/cc4445e7e057a9adf995a9b356a65e3d73b8980d))


### Bug Fixes

* .env.example ([ba1bf71](https://github.com/governify-next/authenticator/commit/ba1bf71764b3a9665744a22af4ab041c16aea3ad))
* don't validate reset code length ([e2cd418](https://github.com/governify-next/authenticator/commit/e2cd41801eaf9cba0690c2890dde7ac2364cab1c))

## [1.3.0](https://github.com/governify-next/authenticator/compare/v1.2.0...v1.3.0) (2026-09-29)


### Features

* add @oas-tools/oas-telemetry for enhanced telemetry support ([d660611](https://github.com/governify-next/authenticator/commit/d66061137f4b47e7162cd7025c0520dd481e67f3))
* add @oas-tools/oas-telemetry for enhanced telemetry support ([6cf9cf3](https://github.com/governify-next/authenticator/commit/6cf9cf3a7b24ee762f8bb95bf77bfec291f88cca))

## [1.2.0](https://github.com/governify-next/authenticator/compare/v1.1.0...v1.2.0) (2026-09-19)


### Features

* extend user creation to allow automatic creation by services ([bcefda5](https://github.com/governify-next/authenticator/commit/bcefda588ccd863f78f1153022faf03e72891833))
* extend user creation to allow automatic creation by services ([f25fdad](https://github.com/governify-next/authenticator/commit/f25fdad53ae9c02a6f312c9b2eecb591d5b5f9ac))


### Bug Fixes

* new version ([2d819a7](https://github.com/governify-next/authenticator/commit/2d819a78f03088689671ba8771c12ccae6a1d132))

## 1.1.0 (2026-09-14)

### Features

- add JOIN_BACKEND_CLIENT_SECRET to environment configuration and service clients ([af86929](https://github.com/governify-next/authenticator/commit/af86929bc58aaefa2c6bd70fac864250f2264e55))
- add pagination to user retrieval and implement session management endpoints ([415815d](https://github.com/governify-next/authenticator/commit/415815dfe793bb8a21c01fb5b035cbdfe6deb032))
- add search users endpoint with validation and pagination support ([253c662](https://github.com/governify-next/authenticator/commit/253c6622bd560968f6b6a2150a10772464c458c8))
- enhance pagination validation with detailed error messages and limits ([7cacf3e](https://github.com/governify-next/authenticator/commit/7cacf3ec13a1b2a5d9f96ea57d1135c3cd219ab0))
- implement anyOf middleware for flexible authentication checks ([c906a78](https://github.com/governify-next/authenticator/commit/c906a7846d0524d1e56b6f6ba42774d3c46491e3))
- implement service client authentication and management features ([23ba5b8](https://github.com/governify-next/authenticator/commit/23ba5b86de60f129c1470703fab8a420214946c5))
- implement superadmin role with enhanced user management and permissions ([a198d8f](https://github.com/governify-next/authenticator/commit/a198d8f722a59ca0132414f226fca7262b091859))
- implement user authentication logic and session management ([9d541ac](https://github.com/governify-next/authenticator/commit/9d541ac16617a3d1aa56e2b2d782a819bbdcd4f3))
- initialize Express API with TypeScript, MongoDB, and Swagger documentation ([98600f7](https://github.com/governify-next/authenticator/commit/98600f73d5a36d85ef0407f7b0353495daa8ad8e))
- migrating user system from scope-manager ([53db931](https://github.com/governify-next/authenticator/commit/53db931b522228c97607efd8c06618c6e607aa8f))

### Bug Fixes

- correct JWT refresh token variable name ([20d0230](https://github.com/governify-next/authenticator/commit/20d023034eb05f6b1bd1b92cc2ba95a9cb5de343))
- update JWT refresh token name ([621511e](https://github.com/governify-next/authenticator/commit/621511ef2e60b7ae2d5707649eeba46746983b25))
- update role assignment descriptions and validation for user management ([4a6d63a](https://github.com/governify-next/authenticator/commit/4a6d63a647c35733e07748cfdc1707279d8f5808))

### Miscellaneous Chores

- prepare v1.1.0 release ([03b3d89](https://github.com/governify-next/authenticator/commit/03b3d897a69d3dbd160ed5ef0ce25570d3dd57a7))
- release 1.1.0 ([50cf2bc](https://github.com/governify-next/authenticator/commit/50cf2bc07e854cfd00f7524b149721221fbe262f))
