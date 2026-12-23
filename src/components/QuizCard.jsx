import React from 'react';
import {ArrowUpRight, ListChecks, Play} from 'lucide-react';
import {TopicArt} from './Artwork';
import {artKind, titleCase} from '../lib/samples';

export default function QuizCard({quiz, onOpen}) {
  const kind = artKind(quiz.category);
  return <button className="quiz-card" onClick={()=>onOpen(quiz)} aria-label={`Open ${quiz.title}`}>
    <div className={`quiz-illustration topic-${kind.replace(' ','-')}`}><TopicArt kind={kind}/></div>
    <div className="quiz-card-body">
      <span className={`topic-label label-${kind.replace(' ','-')}`}>{titleCase(quiz.category)}</span>
      <h3>{quiz.title}</h3>
      <div className="card-footer"><span><ListChecks size={15}/> {quiz.questionCount ?? quiz.questions?.length ?? 0} questions</span>
        <span className="card-arrow"><ArrowUpRight size={17}/></span></div>
    </div>
  </button>;
}
