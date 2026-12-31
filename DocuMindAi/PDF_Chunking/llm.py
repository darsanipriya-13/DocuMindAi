from groq import Groq
import os
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env"))

groq_client = Groq(
    api_key=os.getenv("GROQ_API_KEY")
)


# FUNCTION 1: Build prompt
def build_prompt(context, question):

    prompt = f"""
    You are a helpful assistant that answers questions
    based only on the provided context.

    If the answer is not available in the context,
    say "The information is not available in the document."

    Context:
    {context}

    Question:
    {question}

    Answer:
    """

    return prompt


# FUNCTION 2: Generate answer using Groq
def generate_answer(context, question):

    prompt = build_prompt(context, question)

    response = groq_client.chat.completions.create(
        model="openai/gpt-oss-120b",
        messages=[
            {
                "role": "user",
                "content": prompt
            }
        ],
        temperature=0.2,
        max_tokens=500
    )

    answer = response.choices[0].message.content

    return answer
