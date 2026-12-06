import { routeAcademicIntent } from "./src/services/ai/intentRouter.service.js";

const questions = [
    "What is my attendance?",
    "How many more classes do I need to reach 80% attendance?",
    "Which subjects have low attendance?",
    "Show my marks",
    "Can I achieve my marks target?",
    "What is my latest CGPA?",
    "Show my Monsoon 2025-26 grades",
    "Show my registered theory courses",
    "Hello, how are you?"
];

questions.forEach(question => {
    console.log("\nQuestion:", question);
    console.log(routeAcademicIntent(question));
});