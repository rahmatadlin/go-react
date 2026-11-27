package main

import (
	"log"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

// Model = tabel "employees". Tag binding = aturan validasi request.
type Employee struct {
	ID         uint    `json:"id" gorm:"primaryKey"`
	Name       string  `json:"name" binding:"required"`
	Email      string  `json:"email" binding:"required,email" gorm:"uniqueIndex"`
	Position   string  `json:"position" binding:"required"`
	Department string  `json:"department" binding:"required"`
	Salary     float64 `json:"salary" binding:"required,gt=0"`
}

var db *gorm.DB

func main() {
	// Sesuaikan password dengan PostgreSQL kamu
	dsn := "host=localhost user=postgres password=postgres dbname=employee_db port=5432 sslmode=disable"

	var err error
	db, err = gorm.Open(postgres.Open(dsn), &gorm.Config{TranslateError: true})
	if err != nil {
		log.Fatal("failed to connect database: ", err)
	}
	if err := db.AutoMigrate(&User{}, &Employee{}); err != nil {
		log.Fatal("failed to migrate: ", err)
	}
	seedAdmin()

	r := gin.Default()
	// cors.Default() tidak mengizinkan header Authorization, jadi ditulis eksplisit
	r.Use(cors.New(cors.Config{
		AllowAllOrigins: true,
		AllowMethods:    []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowHeaders:    []string{"Origin", "Content-Type", "Authorization"},
	}))

	r.POST("/api/login", login)

	api := r.Group("/api", authMiddleware)
	api.GET("/employees", getEmployees)
	api.GET("/employees/:id", getEmployee)
	api.POST("/employees", createEmployee)
	api.PUT("/employees/:id", updateEmployee)
	api.DELETE("/employees/:id", deleteEmployee)

	r.Run(":8080")
}
