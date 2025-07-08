import * as dotenv from "dotenv";

// Load environment variables for tests
dotenv.config({ path: ".env.test" });

// Global test setup
beforeEach(() => {
	// Reset any global state if needed
});

afterEach(() => {
	// Cleanup after each test
});

// Global test teardown
afterAll(() => {
	// Global cleanup
});
