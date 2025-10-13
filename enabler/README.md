# Payment Integration Enabler
This module provides an application based on [commercetools Connect](https://docs.commercetools.com/connect), which acts a wrapper implementation to cover frontend components provided by Payment Service Providers (PSPs)

PSPs provide libraries that can be used on client side to load on browser or other user agent which securely load DOM elements for payment methods and/or payment fields inputs. These libraries take control on saving PAN data of customer and reduce PCI scopes of the seller implementation. Now, with the usage of `enabler`, it allows the control to checkout product on when and how to load the `enabler` as connector UI based on business configuration. In cases connector is used directly and not through Checkout product, this connector UI can be loaded directly on frontend than the libraries provided by PSPs. 


## Configuration

### Environment Variables
The enabler requires the following environment variables to be configured in a `.env` file:

```bash
# commercetools Platform API Configuration
VITE_CTP_AUTH_URL=<commercetools auth URL>
VITE_CTP_API_URL=<commercetools API URL>
VITE_CTP_SESSION_URL=<commercetools session URL>
VITE_CTP_CLIENT_ID=<commercetools client ID>
VITE_CTP_CLIENT_SECRET=<commercetools client secret>
VITE_CTP_PROJECT_KEY=<commercetools project key>

# Processor Service Configuration
VITE_PROCESSOR_URL=<processor service URL>

# Security Configuration
VITE_ALLOWED_HOST=<allowed host for CORS>
```

## Getting Started
Please run following npm commands under `enabler` folder for development work in local environment.

#### Install dependencies
```
$ npm install
```
#### Build the application in local environment. NodeJS source codes are then generated under public folder
```
$ npm run build
```
#### Build development site in local environment. The location of the site is http://127.0.0.1:3000/
```
$ npm run dev
```