// Each interactive block belongs to one lesson in the project sequence.
export const lessonActivities={
 'du-lieu':['data'],
 'hieu-svm':['choose'],
 'huan-luyen':['train'],
 'so-co-dinh':['bits'],
 'parallel':['score'],
 'questa':['verify'],
 'uart':['input'],
 'quartus':['files'],
 'baseline':['output','ghep']
};
export const activityLabels={data:'Đọc bốn số đo',choose:'Chọn loài từ ba điểm',train:'Học bảng điểm',bits:'Đổi số thành bit',score:'Nhân và cộng thành ba điểm',verify:'Kiểm tra khối và cả chuỗi',input:'Nhận một mẫu hợp lệ',files:'Tạo tệp và nạp mạch',output:'Hiện và gửi kết quả',ghep:'Ghép hệ thống hoàn chỉnh'};
export function lessonForBlock(id){return Object.keys(lessonActivities).find(lesson=>lessonActivities[lesson].includes(id))||'du-lieu';}
export function activityHref(id){return '#bai/'+lessonForBlock(id)+'/'+(activityLabels[id]?id:'data');}
export function activityForLesson(lesson,requested){const list=lessonActivities[lesson]||[];return list.includes(requested)?requested:list[0];}
