export function getShimmerTemplate(): string {
	return `
		<style>
			@keyframes shimmer {
				0% {
					background-position: -1000px 0;
				}
				100% {
					background-position: 1000px 0;
				}
			}
			.shimmer {
				animation-duration: 2s;
				animation-fill-mode: forwards;
				animation-iteration-count: infinite;
				animation-name: shimmer;
				animation-timing-function: linear;
				background: linear-gradient(to right, #f0f0f0 8%, #e0e0e0 18%, #f0f0f0 33%);
				background-size: 1000px 100%;
			}
			.shimmer-card-form {
				padding: 1rem;
				border: 1px solid #e5e7eb;
				border-radius: 0.5rem;
				background-color: #ffffff;
			}
			.shimmer-input {
				height: 2.5rem;
				margin-bottom: 1rem;
				border-radius: 0.375rem;
				background-color: #f3f4f6;
			}
			.shimmer-label {
				height: 1rem;
				width: 30%;
				margin-bottom: 0.5rem;
				border-radius: 0.25rem;
				background-color: #f3f4f6;
			}
			.shimmer-button {
				height: 2.5rem;
				width: 100%;
				margin-top: 1rem;
				border-radius: 0.375rem;
				background-color: #f3f4f6;
			}
			.shimmer-row {
				display: flex;
				gap: 1rem;
			}
			.shimmer-row > div {
				flex: 1;
			}
		</style>
		<div class="shimmer-card-form">
			<div class="shimmer shimmer-label"></div>
			<div class="shimmer shimmer-input"></div>
			
			<div class="shimmer shimmer-label"></div>
			<div class="shimmer shimmer-input"></div>
			
			<div class="shimmer-row">
				<div>
					<div class="shimmer shimmer-label"></div>
					<div class="shimmer shimmer-input"></div>
				</div>
				<div>
					<div class="shimmer shimmer-label"></div>
					<div class="shimmer shimmer-input"></div>
				</div>
			</div>
			
			<div class="shimmer shimmer-button"></div>
		</div>
	`;
}

export function getErrorTemplate(message: string): string {
	return `
		<style>
			.error-container {
				background-color: #fef2f2;
				border: 1px solid #fecaca;
				border-radius: 0.5rem;
				padding: 1rem;
			}
			.error-content {
				display: flex;
				align-items: flex-start;
			}
			.error-icon {
				flex-shrink: 0;
				width: 1.25rem;
				height: 1.25rem;
				color: #dc2626;
				margin-top: 0.125rem;
			}
			.error-text {
				margin-left: 0.75rem;
			}
			.error-title {
				font-size: 0.875rem;
				font-weight: 500;
				color: #991b1b;
				margin: 0;
			}
			.error-message {
				margin-top: 0.25rem;
				font-size: 0.875rem;
				color: #b91c1c;
				margin-bottom: 0;
			}
		</style>
		<div class="error-container">
			<div class="error-content">
				<svg class="error-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
					<path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
				</svg>
				<div class="error-text">
					<h3 class="error-title">Payment Method Error</h3>
					<p class="error-message">${message}</p>
				</div>
			</div>
		</div>
	`;
}