"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.decodeJWT = decodeJWT;
/**
 * Decodes a JSON Web Token (JWT) without verifying its signature.
 * @param token - The JWT string to decode.
 * @returns An object containing the decoded header, payload, and signature.
 * @throws Error if the token is invalid or improperly formatted.
 */
function decodeJWT(token) {
    if (!token) {
        throw new Error("Token is required");
    }
    var parts = token.split(".");
    if (parts.length !== 3) {
        throw new Error("Invalid JWT format");
    }
    var header = parts[0], payload = parts[1], signature = parts[2];
    try {
        var decodedHeader = JSON.parse(atob(header));
        var decodedPayload = JSON.parse(atob(payload));
        return {
            header: decodedHeader,
            payload: decodedPayload,
            signature: signature,
        };
    }
    catch (error) {
        throw new Error("Failed to decode JWT: " + error.message);
    }
}
/**
 * Helper function to decode Base64 or Base64URL encoded strings.
 * @param input - The Base64/Base64URL encoded string.
 * @returns The decoded string.
 */
function atob(input) {
    return Buffer.from(input, "base64").toString("utf-8");
}
function run() {
    console.log('run()');
    var jwt = 'eyJraWQiOiJ6dSIsImFsZyI6IlJTMjU2In0.eyJmbHgiOnsicGF0aCI6Ii9mbGV4L3YyL3Rva2VucyIsImRhdGEiOiJ2eXYxd2RpYmYydktLdTJwZTVSK1hoQUFFRENvdlJJUXRENzhOclc1bkpadm1aTUhzZ1NnallIWDgyUERaU2NIMGlNdWdTMjVRSnhtbGRYVUhrRjZTS0lBV3VFQVFnc29RY3VqY01zc1k3S2VRbGl2MThadnZvOFQreDErbVJDQnVjYmVYczk0UDR3WkU4VTBSM0dlMm50U2ZnXHUwMDNkXHUwMDNkIiwib3JpZ2luIjoiaHR0cHM6Ly90ZXN0ZmxleC5jeWJlcnNvdXJjZS5jb20iLCJqd2siOnsia3R5IjoiUlNBIiwiZSI6IkFRQUIiLCJ1c2UiOiJlbmMiLCJuIjoiMHZ0U25zLTdIcUt0Q0puVXNXNk9tSnQtNGQwMWx4WUxtanN0Z2hFSG41bmhXRHFhUVgyWnBCYUdULWJPUU5vM1ZnN0syZHFVWHQ2R1V2cUNDSUV0UWF1OW9EWUI3S1JsSk9teG05YjY0SV9taHFBRG5HWlJaSlFjTWtIeFdDMDZuaFFDTW5veEF4d2JxYzRHYW5qdVNuZ0RlWTF2aUJ0VFZNbjRBWHdGWFZkak9WNnFiWGtzRUlCS1I0QXF3TFdjX0JrTkgzVFRiaC1VRnV1a2VacGI5a253RmdEVmJVZGN4dUxvSGxkeDNZSURXRER2YUtGNVJnZWxQbVo1cWtaUjdHUzNYS2RqOE5YSlc4RVk2SE44TjUxLVlpd0FXRHF6RzJubzFHSWRnbkFTNFdVcEdUTFQ4MkVJUHNmTWRhQXZuWmxZdjd1enRCSnViUzhLVXM4Z3dRIiwia2lkIjoiMDhhR3lOUE44clVXOFd6dXF5dmp6Y2JldHMzN2lzUDAifX0sImN0eCI6W3siZGF0YSI6eyJjbGllbnRMaWJyYXJ5SW50ZWdyaXR5Ijoic2hhMjU2LTRrcXJjSkxMbkRiS00rTmFvbmF4VWc4UldwOE5tdG5qUW83UEpjV3JMemdcdTAwM2QiLCJjbGllbnRMaWJyYXJ5IjoiaHR0cHM6Ly90ZXN0ZmxleC5jeWJlcnNvdXJjZS5jb20vbWljcm9mb3JtL2J1bmRsZS92Mi42LjAvZmxleC1taWNyb2Zvcm0ubWluLmpzIiwiYWxsb3dlZENhcmROZXR3b3JrcyI6WyJWSVNBIiwiTUFTVEVSQ0FSRCIsIkFNRVgiLCJDQVJORVQiLCJDQVJURVNCQU5DQUlSRVMiLCJDVVAiLCJESU5FUlNDTFVCIiwiRElTQ09WRVIiLCJFRlRQT1MiLCJFTE8iLCJKQ0IiLCJKQ1JFVyIsIk1BREEiLCJNQUVTVFJPIiwiTUVFWkEiXSwidGFyZ2V0T3JpZ2lucyI6WyJodHRwczovL3d3dy50ZXN0LmNvbSJdLCJtZk9yaWdpbiI6Imh0dHBzOi8vdGVzdGZsZXguY3liZXJzb3VyY2UuY29tIiwiYWxsb3dlZFBheW1lbnRUeXBlcyI6WyJDQVJEIl19LCJ0eXBlIjoibWYtMi4xLjAifV0sImlzcyI6IkZsZXggQVBJIiwiZXhwIjoxNzQ0NzI2MzcwLCJpYXQiOjE3NDQ3MjU0NzAsImp0aSI6IjlneFVDVkxFQ3hueTA2dTUifQ.oVZ2E2-vZJXvLgnJsVFokJicRl5KIZQLpTtz-gXBtDD06k2aJfyAuxVKGjikWVF3k7s2c37D0jkEMdyIerGQgP-gMew7LYuEGF6Tfm_TYv--y7VVY05QB4GDxyxDbEEFPxulKNYlKwki33bgNTA8vE4WCiaGqY98E4jxhWEe5s1ir7tHxYoOrnJGzPZleep_04kFbWgdWRQ7fKZuNbsqj8tNI6atxtzwWgL43Lay8K0elgLwq92tsD-LlZapw_XDFDpZqJqM7vHJefRqfb4IJH2a2yEVPTxdy8YnUK0oHC6olSnHbpC-YvpG8CrI91TwNEWJH2wsF5nAHzXiR5_PEA';
    var result = decodeJWT(jwt);
    console.log('Decoded JWT:', result);
}
console.log('jwt.decoder.ts');
run();
