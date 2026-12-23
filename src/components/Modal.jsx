import React, {useEffect, useRef} from 'react';
import {X} from 'lucide-react';

export default function Modal({title, description, onClose, children, wide = false, className = ''}) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => { if (dialog.open) dialog.close(); };
  }, []);
  return <dialog ref={ref} className={`modal ${wide ? 'modal-wide' : ''} ${className}`} onCancel={e=>{e.preventDefault();onClose();}}
    onClick={e=>{if(e.target === e.currentTarget) onClose();}} aria-labelledby="modal-title">
    <div className="modal-inner">
      <div className="modal-heading">
        <div><h2 id="modal-title">{title}</h2>{description && <p>{description}</p>}</div>
        <button className="icon-button" type="button" onClick={onClose} aria-label="Close dialog"><X size={19}/></button>
      </div>
      {children}
    </div>
  </dialog>;
}
