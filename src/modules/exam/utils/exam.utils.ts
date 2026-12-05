import type { Answer } from "@/modules/exam/types/exam.types";

export function getAnswersByQuestion(
  answers: Answer[]
): Record<number, number> {
  return answers.reduce<Record<number, number>>((result, answer) => {
    if (answer.choiceId !== null) {
      result[answer.questionId] = answer.choiceId;
    }

    return result;
  }, {});
}
