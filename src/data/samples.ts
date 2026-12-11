export interface ExampleRequest {
  id: string;
  label: string;
  text: string;
}

export const EXAMPLE_REQUESTS: ExampleRequest[] = [
  {
    id: 'modern-website',
    label: 'Modern website, quickly',
    text: 'Build a modern website quickly.',
  },
  {
    id: 'restaurant-app',
    label: 'Restaurant app',
    text: 'Hi, I need a simple app for my restaurant, something like Zomato but cleaner. Customers should be able to order online and pay. I will send the logo and menu photos. Need it ASAP, budget is around Rs 25,000.',
  },
  {
    id: 'clear-request',
    label: 'Clear request',
    text: 'Please build a 5 page website for my dental clinic with a contact form and appointment booking. I will provide the text and photos. Deadline is 15 January 2027 and budget is Rs 40,000.',
  },
];
